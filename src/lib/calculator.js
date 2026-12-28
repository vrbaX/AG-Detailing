export const services = [
  {
    id: 'interior', name: 'Hloubkové čištění interiéru',
    title: 'Čištění interiéru',
    description: 'Vyčistíme čalounění, koberce i plasty podle typu materiálu.',
  },
  {
    id: 'exterior', name: 'Mytí a dekontaminace laku',
    title: 'Péče o exteriér',
    description: 'Ručně umyjeme karoserii a kola a odstraníme usazeniny z laku.',
  },
  {
    id: 'correction', name: 'Jednokrokové leštění laku',
    title: 'Korekce laku',
    description: 'Strojním leštěním zmírníme jemné škrábance a obnovíme lesk.',
  },
  {
    id: 'protection', name: 'Keramická ochrana laku',
    title: 'Ochrana laku',
    description: 'Vosk nebo keramický povlak chrání lak a usnadňuje mytí.',
  },
]

export const vehicleSizes = [
  { id: 'compact', label: 'Malý vůz', sizeStep: 0 },
  { id: 'sedan', label: 'Sedan / kombi', sizeStep: 1 },
  { id: 'suv', label: 'SUV / crossover', sizeStep: 2 },
  { id: 'van', label: 'Dodávka / velký vůz' },
]
export const conditions = [
  { id: 'normal', label: 'Běžný stav', base: 1800, perSize: 400, vanPrice: 2800 },
  { id: 'dirty', label: 'Silnější znečištění', base: 2200, perSize: 400, vanPrice: 3200 },
  { id: 'heavy', label: 'Velmi zanedbaný stav', base: 2500, perSize: 500, vanPrice: 3800 },
]

export function calculate(serviceId, vehicleId, conditionId) {
  const service = services.find(item => item.id === serviceId) || services[0]
  const vehicle = vehicleSizes.find(item => item.id === vehicleId) || vehicleSizes[1]
  const condition = conditions.find(item => item.id === conditionId) || conditions[0]
  const estimate = vehicle.id === 'van'
    ? condition.vanPrice
    : condition.base + vehicle.sizeStep * condition.perSize
  return { service, vehicle, condition, estimate }
}

export function readQuote(params) {
  return calculate(params.get('sluzba'), params.get('vuz'), params.get('stav'))
}

export function quoteParams({ service, vehicle, condition }) {
  return new URLSearchParams({ sluzba: service.id, vuz: vehicle.id, stav: condition.id })
}
