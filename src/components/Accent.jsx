// Page titles: the last word is set in the script face, e.g. "HR *Overview*".
export default function Accent({ children }) {
  if (typeof children !== 'string') return children
  const words = children.trim().split(' ')
  const last = words.pop()
  return <>{words.length ? `${words.join(' ')} ` : ''}<span className="accent">{last}</span></>
}
