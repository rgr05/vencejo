import Modal from '../components/Modal'
import EscanerCamara from './EscanerCamara'

interface Props {
  titulo?: string
  indicacion?: string
  onCodigo: (codigo: string) => void
  onCerrar: () => void
}

/** Escáner en una ventana: se cierra solo en cuanto lee un código. */
export default function EscanerModal({ titulo = 'Escanear código', indicacion, onCodigo, onCerrar }: Props) {
  return (
    <Modal titulo={titulo} onCerrar={onCerrar}>
      <EscanerCamara indicacion={indicacion} onCodigo={(c) => { onCodigo(c); onCerrar() }} />
    </Modal>
  )
}
