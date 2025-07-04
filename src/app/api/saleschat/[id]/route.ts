import { prisma } from '@/lib/prisma'
import { validateBusinessToken } from '@/middleware/validateBusiness'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(req: NextRequest) {
  const authError = await validateBusinessToken(req)
  if (authError) return authError

  const url = new URL(req.url)
  const segments = url.pathname.split('/')
  const id = parseInt(segments[segments.length - 1])

  if (isNaN(id)) {
    return NextResponse.json({ error: 'Invalid salesChat ID' }, { status: 400 })
  }

  const salesChat = await prisma.salesChat.findUnique({
    where: { id },
    include: { messages: true },
  })

  if (!salesChat) {
    return NextResponse.json({ error: 'SalesChat not found' }, { status: 404 })
  }

  const user = await prisma.user.findUnique({
    where: { id: salesChat.userId },
  })

  if (!user) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 })
  }

  return NextResponse.json({
    message: 'Data fetched successfully.',
    user,
    salesChat,
  }, { status: 200 })
}

export async function PUT(req: NextRequest) {
  const authError = await validateBusinessToken(req)
  if (authError) return authError

  const url = new URL(req.url)
  const segments = url.pathname.split('/')
  const id = parseInt(segments[segments.length - 1])

  if (isNaN(id)) {
    return NextResponse.json({ error: 'Invalid salesChatId' }, { status: 400 })
  }

  const body = await req.json()
  const { status, summary, aiResponseSummary, interestedProduct, user } = body

  const salesChat = await prisma.salesChat.findUnique({
    where: { id },
    include: { user: true },
  })

  if (!salesChat) {
    return NextResponse.json({ error: 'SalesChat not found' }, { status: 404 })
  }

  if (salesChat.loopEdit >= 8) {
    return NextResponse.json(
      { error: 'SalesChat loopEdit limit reached (8)' },
      { status: 400 }
    )
  }

  await prisma.salesChat.update({
    where: { id },
    data: {
      status,
      summary,
      aiResponseSummary,
      interestedProduct,
      loopEdit: { increment: 1 },
    },
  })

  if (user?.name && !salesChat.user.name) {
    await prisma.user.update({
      where: { id: salesChat.userId },
      data: { name: user.name },
    })
  }

  const [fullUser, fullSalesChat] = await Promise.all([
    prisma.user.findUnique({ where: { id: salesChat.userId } }),
    prisma.salesChat.findUnique({
      where: { id },
      include: { messages: true },
    }),
  ])

  return NextResponse.json({
    message: 'SalesChat updated successfully',
    user: fullUser,
    salesChat: fullSalesChat,
    messageId: null,
  }, { status: 200 })
}
