export const services = [
  {
    id: 'interior', name: 'Hloubkové čištění interiéru', base: 2500,
    title: 'Čištění interiéru',
    description: 'Vyčistíme čalounění, koberce i plasty podle typu materiálu.',
  },
  {
    id: 'exterior', name: 'Mytí a dekontaminace laku', base: 1500,
    title: 'Péče o exteriér',
    description: 'Ručně umyjeme karoserii a kola a odstraníme usazeniny z laku.',
  },
  {
    id: 'correction', name: 'Jednokrokové leštění laku', base: 5000,
    title: 'Korekce laku',
    description: 'Strojním leštěním zmírníme jemné škrábance a obnovíme lesk.',
  },
  {
    id: 'protection', name: 'Keramická ochrana laku', base: 7000,
    title: 'Ochrana laku',
    description: 'Vosk nebo keramický povlak chrání lak a usnadňuje mytí.',
  },
]

export const vehicleFactors = [
  { id: 'compact', label: 'Malý vůz', factor: 1 },
  { id: 'sedan', label: 'Sedan / kombi', factor: 1.15 },
  { id: 'suv', label: 'SUV / crossover', factor: 1.3 },
  { id: 'van', label: 'Dodávka / velký vůz', factor: 1.5 },
]
export const conditionFactors = [
  { id: 'normal', label: 'Běžný stav', factor: 1 },
  { id: 'dirty', label: 'Silnější znečištění', factor: 1.2 },
  { id: 'heavy', label: 'Velmi zanedbaný stav', factor: 1.4 },
]

export function calculate(serviceId, vehicleId, conditionId) {
  const service = services.find(item => item.id === serviceId) || services[0]
  const vehicle = vehicleFactors.find(item => item.id === vehicleId) || vehicleFactors[1]
  const condition = conditionFactors.find(item => item.id === conditionId) || conditionFactors[0]
  const estimate = Math.round(service.base * vehicle.factor * condition.factor / 100) * 100
  return { service, vehicle, condition, estimate }
}

export function readQuote(params) {
  return calculate(params.get('sluzba'), params.get('vuz'), params.get('stav'))
}

export function quoteParams({ service, vehicle, condition }) {
  return new URLSearchParams({ sluzba: service.id, vuz: vehicle.id, stav: condition.id })
}
