import { prisma } from '@/lib/prisma'
import { validateBusinessToken } from '@/middleware/validateBusiness'
import { NextRequest, NextResponse } from 'next/server'

export async function POST(req: NextRequest) {
  const authError = await validateBusinessToken(req)
  if (authError) return authError

  const body = await req.json()
  const { phone, message, sender = 'USER' } = body

  if (!phone || !message) {
    return NextResponse.json({ error: 'Phone and message are required' }, { status: 400 })
  }

  if (!['USER', 'AI'].includes(sender)) {
    return NextResponse.json({ error: 'Sender must be USER or AI' }, { status: 400 })
  }

  const token = req.headers.get('x-business-token')!
  const business = await prisma.business.findUnique({ where: { token } })
  if (!business) {
    return NextResponse.json({ error: 'Business not found' }, { status: 404 })
  }

  let user = await prisma.user.findFirst({
    where: { phone, businessId: business.id },
  })

  if (!user) {
    user = await prisma.user.create({
      data: { phone, businessId: business.id },
    })
  }

  let salesChat = await prisma.salesChat.findFirst({
    where: {
      userId: user.id,
      businessId: business.id,
      NOT: { status: 'CLOSED' },
    },
    orderBy: { createdAt: 'desc' },
  })

  if (!salesChat) {
    salesChat = await prisma.salesChat.create({
      data: {
        userId: user.id,
        businessId: business.id,
      },
    })
  }

  // Verificar inactividad
  const now = new Date()
  const lastInteraction = salesChat.lastInteractionAt
  const INACTIVITY_THRESHOLD_HOURS = 72
  const hoursSinceLastInteraction = lastInteraction
    ? Math.abs(now.getTime() - new Date(lastInteraction).getTime()) / (1000 * 60 * 60)
    : 0

  if (
    hoursSinceLastInteraction >= INACTIVITY_THRESHOLD_HOURS &&
    salesChat.status !== 'PAUSED_BY_INACTIVITY'
  ) {
    await prisma.salesChat.update({
      where: { id: salesChat.id },
      data: {
        lastStatus: salesChat.status,
        status: 'PAUSED_BY_INACTIVITY',
        lastInteractionAt: now,
        loopEdit: 0,
      },
    })
  } else {
    // Actualizar última interacción normalmente y resetear loopEdit
    await prisma.salesChat.update({
      where: { id: salesChat.id },
      data: {
        lastInteractionAt: now,
        loopEdit: 0,
      },
    })
  }

  const newMessage = await prisma.message.create({
    data: {
      userId: user.id,
      salesChatId: salesChat.id,
      content: message,
      sender: sender === 'AI' ? 'AI' : 'USER',
    },
  })

  // Refrescar user y salesChat con info completa
  const [fullUser, fullSalesChat] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.id } }),
    prisma.salesChat.findUnique({
      where: { id: salesChat.id },
      include: { messages: true },
    }),
  ])

  return NextResponse.json(
    {
      message: 'Message saved successfully.',
      user: fullUser,
      salesChat: fullSalesChat,
      messageId: newMessage.id,
    },
    { status: 201 }
  )
}
