import { db } from '@/lib/db'

async function main() {
  // Seed 4 catalysts
  const catalysts = await db.catalyst.createMany({
    data: [
      {
        name: 'Pt/C',
        formula: 'Pt/C 20%',
        color: '#06B6D4',
        tier: 'S',
        isActive: true,
        tof: 912,
        overpotential: 110,
        tafelSlope: 30,
        stability: 92,
        selectivity: 95,
        costEfficiency: 30,
        ecsa: 45.2,
        massActivity: 220,
        onsetPotential: 0.95,
        faradaicEff: 98.5,
        turnoverNumber: 1200,
      },
      {
        name: 'RuO2',
        formula: 'RuO2',
        color: '#10B981',
        tier: 'A',
        isActive: true,
        tof: 480,
        overpotential: 180,
        tafelSlope: 55,
        stability: 88,
        selectivity: 82,
        costEfficiency: 45,
        ecsa: 32.1,
        massActivity: 150,
        onsetPotential: 1.42,
        faradaicEff: 96.2,
        turnoverNumber: 800,
      },
      {
        name: 'Fe-N-C',
        formula: 'Fe-N4/C',
        color: '#D946EF',
        tier: 'B',
        isActive: true,
        tof: 1540,
        overpotential: 380,
        tafelSlope: 75,
        stability: 65,
        selectivity: 78,
        costEfficiency: 85,
        ecsa: 18.5,
        massActivity: 95,
        onsetPotential: 0.82,
        faradaicEff: 92.1,
        turnoverNumber: 2100,
      },
      {
        name: 'MoS2',
        formula: 'MoS2 edge',
        color: '#F59E0B',
        tier: 'B+',
        isActive: true,
        tof: 210,
        overpotential: 320,
        tafelSlope: 68,
        stability: 75,
        selectivity: 72,
        costEfficiency: 70,
        ecsa: 12.3,
        massActivity: 45,
        onsetPotential: 1.15,
        faradaicEff: 89.5,
        turnoverNumber: 350,
      },
    ],
  })

  // Seed activity logs
  const now = new Date()
  const logs = await db.activityLog.createMany({
    data: [
      { name: 'NiFe-LDH CV simulation', status: 'completed', createdAt: new Date(now.getTime() - 2 * 60000) },
      { name: 'Fe-N-C reversible analysis', status: 'completed', createdAt: new Date(now.getTime() - 14 * 60000) },
      { name: 'CoP catalytic FOWA', status: 'completed', createdAt: new Date(now.getTime() - 60 * 60000) },
      { name: 'Pt/C scan rate study', status: 'completed', createdAt: new Date(now.getTime() - 3 * 3600000) },
    ],
  })

  console.log('Seeded:', catalysts.count, 'catalysts,', logs.count, 'activity logs')
}

main()
  .catch(console.error)
  .finally(() => db.$disconnect())
