# amvox-dash-faturamento — regras para qualquer sessão do Claude

## REGRA DURA — sincronização (evitar sobrescrever trabalho)
Este repositório é editado por mais de uma sessão do Claude (Claude Code no Mac e Claude no celular/web).
1. Ao iniciar, o hook `.claude/hooks/sincroniza.sh` roda `git fetch` e, se possível, `git pull --ff-only`. Leia a mensagem "SINCRONIZAÇÃO" no início da sessão.
2. Se aparecer "ATENÇÃO SINCRONIZAÇÃO", não edite nem publique antes de resolver como a mensagem indica.
3. Antes de TODO push: `git pull --rebase origin main`. Se houver conflito, preservar as duas partes e avisar o Silvio.
4. Nunca usar `git push --force`, `git reset --hard` em commits publicados nem apagar arquivos de outra sessão sem pedir.
5. Sessão longa: rode `git pull --rebase` de novo antes de editar um arquivo que você não tocou na última hora.
