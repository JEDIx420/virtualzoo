// One keeper ration per habitat. Use active simulation seconds so a paused
// visit cannot end digestion and changing the lighting doesn't refill a menu.
export const capacity = 3
export const digestion = 180

export function portions(food) {
  if (food === 'Goat' || food === 'Deer') return capacity
  if (['Live chicken', 'Chicken', 'Mutton', 'Rabbit', 'Live rabbit', 'Live tuna', 'Tuna'].includes(food))
    return 2
  return 1
}

export function remaining(a) {
  return a.time < a.digestUntil ? capacity - a.eaten : capacity
}

export function finishMeal(a, food) {
  a.eaten = Math.min(capacity, capacity - remaining(a) + portions(food))
  a.digestUntil = a.time + digestion
  a.meals++
  a.meal = null
}
