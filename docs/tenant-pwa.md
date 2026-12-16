# Instalação do app por oficina

Cada oficina tem uma URL `/oficina/<uuid>/`, um manifesto com identidade própria e ícones PNG de 192 e 512 pixels. A oficina escolhida no login precisa estar vinculada à conta. A troca de oficina abre a URL correspondente.

## Publicação

1. Aplique `supabase/migrations/20261216090000_create_tenant_pwa_icons.sql` depois da migração de oficinas.
2. Publique o app com a função `api/pwa-manifest.js` na Vercel. A função usa `VITE_SUPABASE_URL` no ambiente do servidor quando disponível. Para domínios personalizados, configure essa variável na Vercel com a URL HTTPS do mesmo projeto usado pelo app.
3. Entre na oficina com uma conta vinculada. O app gera os ícones a partir da logo cadastrada e disponibiliza o botão de instalação quando o navegador oferecer a opção.

O bucket `pwa-icons` é público para que o navegador possa buscar os ícones durante a instalação. Somente membros da oficina podem gravar ou listar os ícones dela. As logos originais continuam nos buckets privados. Ao trocar a logo, uma nova versão dos ícones é criada. Versões antigas permanecem no Storage até limpeza administrativa.

O navegador precisa conseguir carregar a logo com CORS para gerar os PNGs. Logos em URLs externas sem CORS precisam ser enviadas pelo cadastro da oficina. Oficinas sem logo usam um ícone genérico.

Instalações antigas feitas com o manifesto global continuam com a identidade antiga. Para obter a identidade da oficina, abra sua URL e instale novamente. O Windows e o navegador controlam a atualização de ícones de apps já instalados.
