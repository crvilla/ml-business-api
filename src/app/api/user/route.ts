import { prisma } from '@/lib/prisma'
import { validateBusinessToken } from '@/middleware/validateBusiness'
import { NextRequest, NextResponse } from 'next/server'

function normalizePhone(phone: string) {
  return phone.replace(/[^0-9]/g, '') // deja solo dígitos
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

  const business = await prisma.business.findUnique({ where: { token } })
  if (!business) {
    return NextResponse.json({ error: 'Business not found' }, { status: 404 })
  }

  const user = await prisma.user.findFirst({
    where: {
      phone: {
        endsWith: phone, // para que funcione con o sin el +
      },
      businessId: business.id,
    },
  })

  if (!user) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 })
  }

  const salesChat = await prisma.salesChat.findFirst({
    where: {
      userId: user.id,
      businessId: business.id,
    },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      status: true,
      summary: true,
      interestedProduct: true,
      aiResponseSummary: true,
      lastInteractionAt: true,
      createdAt: true,
      updatedAt: true,
    },
  })

  return NextResponse.json({
    user: {
      id: user.id,
      phone: user.phone,
      name: user.name,
      email: user.email,
      businessId: user.businessId,
    },
    salesChat,
  })
}
