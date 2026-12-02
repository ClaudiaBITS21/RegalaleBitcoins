import { Layout, StepTitle, useI18n } from './ui.tsx';

// Una dirección que no es ninguna página (handoff SEO, 2/12/2026). Firebase la sirve con 404 y
// esta misma web; antes caía en la home con 200.
export function NotFoundPage({ testnet }: { readonly testnet: boolean }) {
  const { t } = useI18n();
  return (
    <Layout testnet={testnet}>
      <div class="paso">
        <StepTitle>{t('noEncontrada.titulo')}</StepTitle>
        <p class="texto-suave">{t('noEncontrada.texto')}</p>
        <a class="boton boton-primario" href="/">
          {t('noEncontrada.volver')}
        </a>
      </div>
    </Layout>
  );
}
