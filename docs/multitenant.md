# Oficinas e isolamento de dados

A aplicação seleciona uma oficina vinculada à conta após o login. As consultas incluem o identificador da oficina e o banco aplica RLS e vínculos entre registros da mesma oficina. Os IDs existentes são preservados. Os papéis de associação identificam membros e administradores, com o mesmo acesso operacional nesta versão.

## Publicação

As migrações em `supabase/migrations` registram a sequência de preparação. Se foram executadas pelo SQL Editor, confira o estado real do banco e o histórico do Supabase antes de registrar versões como aplicadas. Não execute `supabase db push` sobre uma instalação sem histórico reconciliado.

A migração de oficinas contém verificações de pré-condições e não deve ser repetida em um banco já migrado. Se uma execução anterior apresentou erro, audite o estado antes de qualquer nova tentativa. A migração de ícones do PWA cria o bucket público exclusivo dos ícones derivados e exige a estrutura de oficinas existente.

Publique o aplicativo atualizado com a migração de ícones aplicada. Confira o acesso das contas existentes, a seleção de oficina e a geração dos ícones. Consulte `docs/tenant-pwa.md` para a instalação. Preserve cópias verificadas do banco e do Storage antes de alterar o banco de produção.

A criação de oficinas e associações é administrativa. Os buckets de documentos, logos originais e fotos devem permanecer privados. O bucket `pwa-icons` é público para instalação dos ícones.
