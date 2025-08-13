// src/app/api/reports/saleschat-status/route.ts
import { prisma } from '@/lib/prisma'
import { validateBusinessToken } from '@/middleware/validateBusiness'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(req: NextRequest) {
  // Validar token de negocio
  const authError = await validateBusinessToken(req)
  if (authError) return authError

  const { searchParams } = new URL(req.url)
  const from = searchParams.get('from')
  const to = searchParams.get('to')

  if (!from || !to) {
    return NextResponse.json({ error: 'Parámetros from y to son requeridos' }, { status: 400 })
  }

  const token = req.headers.get('x-business-token')!
  const business = await prisma.businessChat.findUnique({ where: { token } })

  if (!business) {
    return NextResponse.json({ error: 'Business no encontrado' }, { status: 404 })
  }

  // Traer salesChats en rango de fechas
  const salesChats = await prisma.salesChat.findMany({
    where: {
      businessId: business.id,
      createdAt: {
        gte: new Date(from),
        lte: new Date(to),
      },
    },
    select: { status: true },
  })

  // Agrupación de estados
  const statusMap: Record<string, string> = {
    ACTIVE: 'Activos',
    INTERESTED: 'Interés',
    CLEAR_INTEREST: 'Interés claro',
    QUALIFYING: 'Calificación',
    QUALIFIED: 'Calificación',
    WAITING_INFO: 'Pend. info/doc',
    WAITING_DOCS: 'Pend. info/doc',
    PAUSED_BY_INACTIVITY: 'Pausa',
    LEAD: 'Lead exitoso',
    CLOSED_LEAD: 'Lead exitoso',
    CLOSED: 'Cerrados sin éxito',
    ESCALATED: 'No gestionados',
    LOST: 'No gestionados',
  }

  const grouped: Record<string, number> = {}

  for (const sc of salesChats) {
    const groupName = statusMap[sc.status] || 'Otros'
    grouped[groupName] = (grouped[groupName] || 0) + 1
  }

  const result = Object.entries(grouped).map(([name, value]) => ({
    name,
    value,
  }))

  return NextResponse.json(result)
}
