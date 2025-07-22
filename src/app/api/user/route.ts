import { prisma } from '@/lib/prisma'
import { validateBusinessToken } from '@/middleware/validateBusiness'
import { NextRequest, NextResponse } from 'next/server'

function normalizePhone(phone: string) {
  return phone.replace(/[^0-9]/g, '')
}

export async function GET(req: NextRequest) {
  const authError = await validateBusinessToken(req)
  if (authError) return authError

  const rawPhone = req.nextUrl.searchParams.get('phone')
  if (!rawPhone) {
    return NextResponse.json({ error: 'Phone is required' }, { status: 400 })
  }

  const phone = normalizePhone(rawPhone)
  const token = req.headers.get('x-business-token')!

  const business = await prisma.businessChat.findUnique({ where: { token } })
  if (!business) {
    return NextResponse.json({ error: 'Business not found' }, { status: 404 })
  }

  const user = await prisma.user.findFirst({
    where: {
      phone: {
        endsWith: phone,
      },
      businessId: business.id,
    },
    include: {
      salesChats: true,
    },
  })

  if (!user) {
    return NextResponse.json({
      salesChat: {
        status: 'NEW_USER',
      },
    })
  }

  // Buscar si hay algún chat con status ESCALATED o PAUSED_BY_INACTIVITY
  const escalatedChat = user.salesChats.find(chat =>
    chat.status === 'ESCALATED' || chat.status === 'PAUSED_BY_INACTIVITY'
  )

  const status = escalatedChat?.status ?? 'ACTIVE'

  return NextResponse.json({
    user: {
      id: user.id,
      phone: user.phone,
      name: user.name,
      email: user.email,
      businessId: user.businessId,
    },
    salesChat: {
      status,
    },
  })
}
