import { prisma } from '@/lib/prisma'
import { NextRequest, NextResponse } from 'next/server'
import { randomBytes } from 'crypto'

const MAILO_ADMIN = process.env.MAILO_ADMIN || 'http://localhost:3000'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { slug, apiKeyPrivate } = body

    if (!slug || !apiKeyPrivate) {
      return NextResponse.json(
        { error: 'slug y apiKeyPrivate son requeridos' },
        { status: 400 }
      )
    }

    const validateUrl = `${MAILO_ADMIN}/api/business/${slug}`

    const res = await fetch(validateUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ apiKeyPrivate }),
    })

    if (!res.ok) {
      return NextResponse.json({ error: 'Error validando API key' }, { status: 500 })
    }

    const { valid } = await res.json()

    if (!valid) {
      return NextResponse.json({ error: 'API Key inválida' }, { status: 401 })
    }

    const token = randomBytes(24).toString('hex')

    const newBusiness = await prisma.businessChat.create({
      data: {
        token,
        status: 'ACTIVE',
      },
    })

    return NextResponse.json({
      message: 'Business registrado exitosamente.',
      businessId: newBusiness.id,
      token: newBusiness.token,
      status: newBusiness.status,
    }, { status: 201 })

  } catch (error) {
    console.error('Error creando businessChat:', error)
    return NextResponse.json({ error: 'Error del servidor' }, { status: 500 })
  }
}
