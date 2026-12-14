# Cia Conecta

Portal, Controle de Preço e Cia das Escalas com autenticação Supabase e autorização no servidor.

## Executar

Node.js 22 ou superior. Instale com `npm ci`, execute testes com `npm test` e inicie com `npm start`.

Configure SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SESSION_SECRET e ALLOWED_EMAILS somente no ambiente da hospedagem. Não coloque credenciais neste repositório. PUBLIC_ORIGIN é opcional no Render, que fornece RENDER_EXTERNAL_URL.

Os cadastros de produtos e favoritos continuam locais ao navegador, separados por usuário. O Cia das Escalas usa a mesma sessão do portal e salva os planejamentos na tabela cia_planners, com RLS por proprietário e controle de revisão para evitar sobrescritas entre abas. Os demais sistemas mantêm suas autenticações originais.
