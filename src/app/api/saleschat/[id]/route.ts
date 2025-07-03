import { prisma } from '@/lib/prisma'
import { validateBusinessToken } from '@/middleware/validateBusiness'
import { NextRequest, NextResponse } from 'next/server'


export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const authError = await validateBusinessToken(req)
  if (authError) return authError

  try {
    const salesChatId = parseInt(params.id)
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
