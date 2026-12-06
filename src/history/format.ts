const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** A Session's date as History rows show it: `Sat 6 Dec`, with the year when it isn't this year. */
export function formatHistoryDate(at: number, now: number = Date.now()): string {
  const d = new Date(at)
  const day = `${weekdays[d.getDay()]} ${d.getDate()} ${months[d.getMonth()]}`
  return d.getFullYear() === new Date(now).getFullYear() ? day : `${day} ${d.getFullYear()}`
}

/** `1 set logged`, `5 sets logged`. */
export function setsLogged(count: number): string {
  return `${count} ${count === 1 ? 'set' : 'sets'} logged`
}
