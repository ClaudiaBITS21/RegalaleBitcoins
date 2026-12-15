import { useI18n } from '../ui.tsx';
import './bitin.css';

export type BitinScene = 'entrada' | 'bienvenida' | 'palabras' | 'billetera' | 'guia' | 'direccion' | 'confirmar' | 'enviado' | 'programado' | 'opciones';
type Copy = Record<BitinScene, readonly [string, string]> & { experto: string; ocultar: string; mostrar: string };

const es: Copy = {
  entrada: ['¡Hola! Soy Bitín.', '¿Te regalaron bitcoin? Abrí el enlace que recibiste y te acompaño a guardarlo en tu propia billetera, aunque sea tu primera vez.'],
  bienvenida: ['¡Qué lindo regalo! Soy Bitín.', 'Te regalaron una parte de Bitcoin que podés guardar bajo tu propio control. ¿Es tu primera vez? Te acompaño paso a paso: no necesitás comprar nada. Si ya sabés cómo recibirlo, podés ir directo.'],
  palabras: ['Primero, abrimos tu regalo.', 'Buscá las cuatro palabras que te envió quien te hizo el regalo, por separado del enlace. Son la llave del regalo, no las palabras de respaldo de una billetera.'],
  billetera: ['Ahora, un lugar propio para guardarlo.', 'Una billetera de Bitcoin te permite recibir y controlar tus bitcoins. Si todavía no tenés una, te muestro cómo crearla.'],
  guia: ['Tu respaldo es lo más importante.', 'Anotá las palabras de recuperación de tu nueva billetera en papel y guardalas en un lugar seguro. No las ingreses acá, no las fotografíes ni las compartas, ni siquiera conmigo.'],
  direccion: ['¡Ya casi estamos!', 'En tu billetera buscá «Recibir». Copiá la dirección (no las palabras de respaldo) y comprobá que coincida antes de seguir.'],
  confirmar: ['Una última revisión.', 'Vas a ver cuánto llega a tu billetera y la comisión de la red Bitcoin. Si aparece una opción más económica, podés elegir esperar. Revisá todo antes de confirmar.'],
  enviado: ['¡Tu regalo va en camino!', 'Revisá tu billetera. La red todavía puede tardar en confirmar la transferencia. Guardá bien tu respaldo: es tu responsabilidad y tu independencia.'],
  programado: ['¡Dejaste el envío preparado!', 'La transferencia quedó programada. Todavía no llegó a tu billetera: podés volver a consultar el estado del regalo.'],
  opciones: ['¿Y ahora qué hago con mis bitcoins?', 'Podés guardarlos, usarlos para pagar o venderlos. No hace falta decidir hoy. Su precio puede variar; lo importante es que conozcas tus opciones.'],
  experto: 'Ya sé cómo hacerlo, ir directo',
  ocultar: 'Ocultar guía de Bitín',
  mostrar: 'Mostrar guía de Bitín',
};
const tu: Copy = {
  ...es,
  entrada: ['¡Hola! Soy Bitín.', '¿Te regalaron bitcoin? Abre el enlace que recibiste y te acompaño a guardarlo en tu propia billetera, aunque sea tu primera vez.'],
  bienvenida: ['¡Qué lindo regalo! Soy Bitín.', 'Te regalaron una parte de Bitcoin que puedes guardar bajo tu propio control. ¿Es tu primera vez? Te acompaño paso a paso: no necesitas comprar nada. Si ya sabes cómo recibirlo, puedes ir directo.'],
  palabras: ['Primero, abrimos tu regalo.', 'Busca las cuatro palabras que te envió quien te hizo el regalo, por separado del enlace. Son la llave del regalo, no las palabras de respaldo de una billetera.'],
  billetera: ['Ahora, un lugar propio para guardarlo.', 'Una billetera de Bitcoin te permite recibir y controlar tus bitcoins. Si todavía no tienes una, te muestro cómo crearla.'],
  guia: ['Tu respaldo es lo más importante.', 'Anota las palabras de recuperación de tu nueva billetera en papel y guárdalas en un lugar seguro. No las introduzcas aquí, no las fotografíes ni las compartas, ni siquiera conmigo.'],
  direccion: ['¡Ya casi estamos!', 'En tu billetera busca «Recibir». Copia la dirección (no las palabras de respaldo) y comprueba que coincida antes de seguir.'],
  confirmar: ['Una última revisión.', 'Vas a ver cuánto llega a tu billetera y la comisión de la red Bitcoin. Si aparece una opción más económica, puedes elegir esperar. Revisa todo antes de confirmar.'],
  enviado: ['¡Tu regalo va en camino!', 'Revisa tu billetera. La red todavía puede tardar en confirmar la transferencia. Guarda bien tu respaldo: es tu responsabilidad y tu independencia.'],
  programado: ['¡Dejaste el envío preparado!', 'La transferencia quedó programada. Todavía no llegó a tu billetera: puedes volver a consultar el estado del regalo.'],
  opciones: ['¿Y ahora qué hago con mis bitcoins?', 'Puedes guardarlos, usarlos para pagar o venderlos. No hace falta decidir hoy. Su precio puede variar; lo importante es que conozcas tus opciones.'],
};
const en: Copy = {
  entrada: ['Hi! I’m Bitín.', 'Received bitcoin as a gift? Open the link you received and I’ll help you save it in your own wallet, even if it’s your first time.'],
  bienvenida: ['What a lovely gift! I’m Bitín.', 'You’ve been given a piece of Bitcoin you can keep under your own control. First time? I’ll guide you step by step, without having to buy anything. If you already know how, you can go straight ahead.'],
  palabras: ['First, let’s unlock your gift.', 'Find the four words the giver sent separately from the link. They unlock your gift, not your wallet backup.'],
  billetera: ['Now, a place of your own to keep it.', 'A Bitcoin wallet lets you receive and control your bitcoin. If you don’t have one yet, I’ll show you how to create one.'],
  guia: ['Your backup matters most.', 'Write your new wallet’s recovery words on paper and keep them somewhere safe. Never enter them here, photograph them or share them, not even with me.'],
  direccion: ['Almost there!', 'Find “Receive” in your wallet. Copy the address, not your recovery words, and check that it matches before continuing.'],
  confirmar: ['One last check.', 'You’ll see how much goes to your wallet and the Bitcoin network fee. If a cheaper option appears, you can choose to wait. Review everything before confirming.'],
  enviado: ['Your gift is on its way!', 'Check your wallet. The network might still take time to confirm the transfer. Keep your backup safe; it’s your responsibility and independence.'],
  programado: ['Your transfer is scheduled!', 'It hasn’t reached your wallet yet. You can return to check the status of your gift.'],
  opciones: ['What can I do with my bitcoin now?', 'You can keep it, spend it or sell it. You don’t have to decide today. Its price can change; what matters is knowing your options.'],
  experto: 'I know how, go straight ahead',
  ocultar: 'Hide Bitín’s guide',
  mostrar: 'Show Bitín’s guide',
};
const pt: Copy = {
  entrada: ['Olá! Eu sou o Bitín.', 'Ganhou bitcoin? Abra o link que recebeu e vou ajudar você a guardá-lo na sua própria carteira, mesmo que seja a primeira vez.'],
  bienvenida: ['Que presente legal! Eu sou o Bitín.', 'Você ganhou uma parte do Bitcoin que pode guardar sob seu próprio controle. É sua primeira vez? Vou acompanhar você passo a passo, sem precisar comprar nada. Se já sabe como receber, pode ir direto.'],
  palabras: ['Primeiro, vamos abrir seu presente.', 'Procure as quatro palavras que a pessoa enviou separadamente do link. Elas são a chave do presente, não as palavras de recuperação de uma carteira.'],
  billetera: ['Agora, um lugar só seu para guardá-lo.', 'Uma carteira de Bitcoin permite receber e controlar seus bitcoins. Se ainda não tem uma, vou mostrar como criar.'],
  guia: ['Seu backup é o mais importante.', 'Anote as palavras de recuperação da nova carteira em papel e guarde-as em local seguro. Não digite aqui, não fotografe nem compartilhe, nem comigo.'],
  direccion: ['Estamos quase lá!', 'Na sua carteira, procure “Receber”. Copie o endereço, não as palavras de recuperação, e confira se é o mesmo antes de continuar.'],
  confirmar: ['Uma última conferência.', 'Você verá quanto chega à carteira e a taxa da rede Bitcoin. Se aparecer uma opção mais barata, pode escolher esperar. Confira tudo antes de confirmar.'],
  enviado: ['Seu presente está a caminho!', 'Confira sua carteira. A rede ainda pode demorar para confirmar a transferência. Proteja seu backup: é sua responsabilidade e independência.'],
  programado: ['Sua transferência foi agendada!', 'Ainda não chegou à sua carteira. Você pode voltar para consultar o status do presente.'],
  opciones: ['E agora, o que faço com meus bitcoins?', 'Você pode guardar, usar para pagar ou vender. Não precisa decidir hoje. O preço pode variar; o importante é conhecer suas opções.'],
  experto: 'Já sei como fazer, ir direto',
  ocultar: 'Ocultar guia do Bitín',
  mostrar: 'Mostrar guia do Bitín',
};
const it: Copy = {
  entrada: ['Ciao! Sono Bitín.', 'Hai ricevuto bitcoin in regalo? Apri il link che hai ricevuto e ti aiuterò a conservarli nel tuo portafoglio, anche se è la prima volta.'],
  bienvenida: ['Che bel regalo! Sono Bitín.', 'Hai ricevuto una parte di Bitcoin che puoi conservare sotto il tuo controllo. È la prima volta? Ti accompagno passo passo, senza dover comprare nulla. Se sai già come fare, puoi andare direttamente avanti.'],
  palabras: ['Per prima cosa, apriamo il regalo.', 'Cerca le quattro parole inviate separatamente dal link. Sono la chiave del regalo, non le parole di recupero del portafoglio.'],
  billetera: ['Ora, un posto tutto tuo per conservarlo.', 'Un portafoglio Bitcoin ti permette di ricevere e controllare i tuoi bitcoin. Se non ne hai uno, ti mostro come crearlo.'],
  guia: ['Il backup è la cosa più importante.', 'Scrivi su carta le parole di recupero del nuovo portafoglio e conservale al sicuro. Non inserirle qui, non fotografarle né condividerle, nemmeno con me.'],
  direccion: ['Ci siamo quasi!', 'Nel portafoglio cerca “Ricevi”. Copia l’indirizzo, non le parole di recupero, e verifica che corrisponda prima di proseguire.'],
  confirmar: ['Un ultimo controllo.', 'Vedrai quanto arriva al portafoglio e la commissione della rete Bitcoin. Se compare un’opzione più economica, puoi aspettare. Controlla tutto prima di confermare.'],
  enviado: ['Il tuo regalo è in viaggio!', 'Controlla il portafoglio. La rete potrebbe impiegare ancora tempo a confermare il trasferimento. Proteggi il backup: è la tua responsabilità e indipendenza.'],
  programado: ['Il trasferimento è programmato!', 'Non è ancora arrivato al portafoglio. Puoi tornare per controllare lo stato del regalo.'],
  opciones: ['E ora, cosa faccio con i miei bitcoin?', 'Puoi conservarli, spenderli o venderli. Non serve decidere oggi. Il prezzo può variare; l’importante è conoscere le opzioni.'],
  experto: 'So già come fare, vai avanti',
  ocultar: 'Nascondi la guida di Bitín',
  mostrar: 'Mostra la guida di Bitín',
};

export function useBitinCopy(): Copy {
  const { lang, trato } = useI18n();
  return lang === 'en' ? en : lang === 'pt' ? pt : lang === 'it' ? it : trato === 'tu' ? tu : es;
}

/** Orientación opcional, sin datos del regalo, sin red adicional, ni acceso a las claves. */
export function BitinGuide({ scene, visible = true, onToggle }: { scene: BitinScene; visible?: boolean; onToggle?: () => void }) {
  const copy = useBitinCopy();
  const [title, body] = copy[scene];
  const pose = scene === 'entrada' || scene === 'bienvenida' || scene === 'enviado' ? 'saludo' : scene === 'guia' || scene === 'opciones' || scene === 'programado' ? 'sentado' : 'camina';
  return (
    <section class={`bitin-guia${visible ? '' : ' bitin-guia-oculta'}`} aria-label="Bitín">
      {visible && (
        <div class="bitin-mensaje">
          <span class={`bitin-figura bitin-${pose}`} aria-hidden="true" />
          <div class="bitin-texto">
            <strong>{title}</strong>
            <p>{body}</p>
          </div>
        </div>
      )}
      {onToggle !== undefined && (
        <button type="button" class="boton-texto bitin-toggle" aria-expanded={visible} onClick={onToggle}>
          {visible ? copy.ocultar : copy.mostrar}
        </button>
      )}
    </section>
  );
}
