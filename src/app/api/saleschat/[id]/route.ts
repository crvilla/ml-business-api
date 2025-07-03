import { prisma } from '@/lib/prisma'
import { validateBusinessToken } from '@/middleware/validateBusiness'
import { NextRequest, NextResponse } from 'next/server'

type ContextWithParams = {
  params: {
    id: string
  }
}

export async function GET(req: NextRequest, context: ContextWithParams) {
  const authError = await validateBusinessToken(req)
  if (authError) return authError

  const id = parseInt(context.params.id)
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

export async function PUT(req: NextRequest, context: ContextWithParams) {
  const authError = await validateBusinessToken(req)
  if (authError) return authError

  try {
    const salesChatId = parseInt(context.params.id)
    if (isNaN(salesChatId)) {
      return NextResponse.json({ error: 'Invalid salesChatId' }, { status: 400 })
    }

    const body = await req.json()
    const { status, summary, aiResponseSummary, interestedProduct, user } = body

    const salesChat = await prisma.salesChat.findUnique({
      where: { id: salesChatId },
      include: { user: true },
    })

    if (!salesChat) {
      return NextResponse.json({ error: 'SalesChat not found' }, { status: 404 })
    }

    await prisma.salesChat.update({
      where: { id: salesChatId },
      data: {
        status,
        summary,
        aiResponseSummary,
        interestedProduct,
      },
    })

    if (user?.name && !salesChat.user.name) {
      await prisma.user.update({
        where: { id: salesChat.userId },
        data: { name: user.name },
      })
    }

    return NextResponse.json({
      message: 'SalesChat updated successfully',
      salesChatId,
      updated: {
        status,
        summary,
        aiResponseSummary,
        interestedProduct,
        userName: user?.name ?? null,
      },
    }, { status: 200 })
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error'
    return NextResponse.json({ error: 'Server error', detail: errorMessage }, { status: 500 })
  }
}
