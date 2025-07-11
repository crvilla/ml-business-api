// src/middleware/validateBusiness.ts
import { prisma } from '@/lib/prisma'
import { NextRequest, NextResponse } from 'next/server'

export async function validateBusinessToken(req: NextRequest) {
  const token = req.headers.get('x-business-token')

  if (!token) {
    return NextResponse.json({ error: 'Missing business token' }, { status: 401 })
  }

  const business = await prisma.businessChat.findUnique({
    where: { token },
  })

  if (!business || business.status !== 'ACTIVE') {
    return NextResponse.json({ error: 'Invalid or inactive business token' }, { status: 403 })
  }

  return null
}
