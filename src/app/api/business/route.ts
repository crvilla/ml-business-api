import { prisma } from '@/lib/prisma'
import { NextRequest, NextResponse } from 'next/server'
import { randomBytes } from 'crypto'

const PRIVATE_TOKEN = process.env.PRIVATE_TOKEN

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { token_private } = body

    if (token_private !== PRIVATE_TOKEN) {
      return NextResponse.json({
        error: 'Unauthorized. Invalid private token.'
      }, { status: 401 })
    }

    const token = randomBytes(24).toString('hex')

    const newBusiness = await prisma.businessChat.create({
      data: {
        token,
        status: 'ACTIVE',
      },
    })

    return NextResponse.json({
      message: 'Business registered successfully.',
      businessId: newBusiness.id,
      token: newBusiness.token,
      status: newBusiness.status,
    }, { status: 201 })

  } catch (error) {
    console.error('Error creating business:', error)
    return NextResponse.json({
      error: 'Failed to register business.',
    }, { status: 500 })
  }
}
