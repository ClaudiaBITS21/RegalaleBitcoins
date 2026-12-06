// Errores de la API: código estable para la web y mensaje para el log.

export type ErrorCode =
  | 'regalo_no_encontrado'
  | 'nombre_invalido'
  | 'paises_invalidos'
  | 'slug_ocupado'
  | 'slug_invalido'
  | 'ya_pedida'
  | 'falta_logo'
  | 'no_pendiente'
  | 'mail_de_otro_dominio'
  | 'estado_invalido'
  | 'regalo_no_disponible'
  | 'pedido_invalido'
  | 'cupon_invalido'
  | 'cupon_vencido'
  | 'cupon_no_empezo'
  | 'regalo_abierto'
  | 'cupon_de_un_uso'
  | 'usos_menos_que_usados'
  | 'cupon_usado'
  | 'solo_admin'
  | 'pedido_vencido'
  | 'cupon_creditos_usados'
  | 'cupon_descuento_usado'
  | 'cupon_agotado'
  | 'cupon_no_aplica'
  | 'cupon_es_de_canje'
  | 'cupon_es_de_compra'
  | 'cupon_de_otra_cuenta'
  | 'sin_boveda'
  | 'ya_denunciada'
  | 'lista_pausada'
  | 'vinculo_invalido'
  | 'lote_invalido'
  | 'cupon_existente'
  | 'ya_es_admin'
  | 'admin_fijo'
  | 'transaccion_invalida'
  | 'fondos_cambiaron'
  | 'ya_reclamado'
  | 'no_es_tuyo'
  | 'tope_altas'
  | 'cadena_no_disponible'
  | 'difusion_rechazada'
  | 'regalo_existente'
  | 'monto_invalido'
  | 'demasiados_pedidos'
  | 'no_autorizado'
  | 'cuenta_existente'
  | 'passkey_invalida'
  | 'passkey_desconocida'
  | 'sesion_requerida'
  | 'link_invalido'
  | 'no_encontrado'
  | 'cuenta_inexistente'
  | 'avanzado_no_habilitado'
  | 'producto_invalido'
  | 'cobro_no_configurado'
  | 'fundadores_agotados'
  | 'agotado'
  | 'plan_requerido'
  | 'cuenta_requerida'
  | 'passkey_requerida'
  | 'sin_creditos'
  | 'direccion_invalida'
  | 'arrepentimiento_vencido'
  | 'creditos_usados'
  | 'tope_diario'
  | 'regalo_con_fondos';

export class ApiError extends Error {
  readonly status: 400 | 401 | 403 | 404 | 409 | 422 | 429 | 502;
  readonly code: ErrorCode;
  /** Datos para que la web arme el mensaje (por ejemplo, cuánto queda del tope diario). */
  readonly data: Readonly<Record<string, string | number>> | undefined;
  constructor(status: 400 | 401 | 403 | 404 | 409 | 422 | 429 | 502, code: ErrorCode, message: string = code, data?: Readonly<Record<string, string | number>>) {
    super(message);
    this.status = status;
    this.code = code;
    this.data = data;
  }
}
