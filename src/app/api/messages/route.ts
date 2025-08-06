import { prisma } from '@/lib/prisma'
import { validateBusinessToken } from '@/middleware/validateBusiness'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(req: NextRequest) {
  const authError = await validateBusinessToken(req)
  if (authError) return authError

  const { searchParams } = new URL(req.url)
  const phone = searchParams.get('phone')

  if (!phone) {
    return NextResponse.json({ error: 'Phone es requerido' }, { status: 400 })
  }

  const token = req.headers.get('x-business-token')!
  const business = await prisma.businessChat.findUnique({ where: { token } })

  if (!business) {
    return NextResponse.json({ error: 'Business no encontrado' }, { status: 404 })
  }

  const user = await prisma.user.findFirst({
    where: { phone, businessId: business.id },
  })

  if (!user) {
    return NextResponse.json({
      user: null,
      salesChat: null,
      messages: [],
    })
  }

  const salesChat = await prisma.salesChat.findFirst({
    where: {
      userId: user.id,
      businessId: business.id,
      NOT: { status: { in: ['CLOSED', 'CLOSED_LEAD'] } },
    },
    orderBy: { createdAt: 'desc' },
  })

  if (!salesChat) {
    return NextResponse.json({
      user,
      salesChat: null,
      messages: [],
    })
  }

  const messages = await prisma.message.findMany({
    where: { salesChatId: salesChat.id },
    orderBy: { createdAt: 'asc' }, // En orden cronológico
  })

  return NextResponse.json({
    user,
    salesChat,
    messages,
  })
}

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
  const business = await prisma.businessChat.findUnique({ where: { token } })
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
      NOT: { status: { in: ['CLOSED', 'CLOSED_LEAD'] } },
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
        lastInteractionAt: now
      },
    })
  } else {
    await prisma.salesChat.update({
      where: { id: salesChat.id },
      data: {
        lastInteractionAt: now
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

  // Obtener los últimos 6 mensajes del chat (más recientes primero)
  const lastChats = await prisma.message.findMany({
    where: { salesChatId: salesChat.id },
    orderBy: { createdAt: 'desc' },
    take: 6,
  })

  // Obtiene todos los mensajes del chat ordenados por fecha descendente
  const [fullUser, fullSalesChatWithMessages] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.id } }),
    prisma.salesChat.findUnique({
      where: { id: salesChat.id },
      include: { messages: { orderBy: { createdAt: 'desc' } } },
    }),
  ])

  // Filtra los últimos mensajes por tipo
  const lastMessageFromUser = fullSalesChatWithMessages?.messages.find(m => m.sender === 'USER')?.content || null
  const lastMessageFromAI = fullSalesChatWithMessages?.messages.find(m => m.sender === 'AI')?.content || null

  // Excluye messages usando desestructuración
  const {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    messages: _,
    ...salesChatWithoutMessages
  } = fullSalesChatWithMessages!

  return NextResponse.json(
    {
      message: 'Message saved successfully.',
      user: fullUser,
      salesChat: {
        ...salesChatWithoutMessages,
        lastMessageFromUser,
        lastMessageFromAI,
      },
      last_chats: lastChats,
      messageId: newMessage.id,
    },
    { status: 201 }
  )
}
