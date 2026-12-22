import { asset } from '../lib/bonds'

/** De winnaarscheque in de stijl van het programma – met de naam in plaats van het geldbedrag. */
export function Cheque({ name, small }: { name: string; small?: boolean }) {
  const len = name.length
  const fs = small ? (len > 8 ? 46 : 60) : (len > 8 ? 120 : 160)
  return (
    <div className={'cheque' + (small ? ' small' : '')}>
      <span className="cq-corner tl" /><span className="cq-corner tr" /><span className="cq-corner bl" /><span className="cq-corner br" />
      <img className="cq-logo" src={asset('logo-bondgenoten.jpg')} />
      <div className="cq-name" style={{ fontSize: fs }}>{name.toUpperCase()}</div>
      <div className="cq-line"><i />DE BONDGENOTEN · KERSTEDITIE 2026<i /></div>
      <div className="cq-badge">WINNAAR</div>
    </div>
  )
}
