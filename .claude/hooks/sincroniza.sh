#!/bin/bash
# Roda ao abrir (e ao retomar) o Claude Code neste repositório.
# Objetivo: trazer o que foi publicado por outra sessão (ex.: Claude no celular/web) ANTES de qualquer edição,
# para nunca sobrescrever trabalho alheio. Não apaga nada, não força nada.
# O texto impresso aqui entra no contexto do Claude Code.

cd "${CLAUDE_PROJECT_DIR:-.}" 2>/dev/null || exit 0
git rev-parse --is-inside-work-tree >/dev/null 2>&1 || exit 0

RAMO=$(git rev-parse --abbrev-ref HEAD 2>/dev/null)
# macOS não tem "timeout" por padrão: usa se existir
T=""; command -v timeout >/dev/null 2>&1 && T="timeout 20"
if ! GIT_TERMINAL_PROMPT=0 $T git fetch -q origin 2>/dev/null; then
  echo "SINCRONIZAÇÃO: sem acesso ao GitHub agora (git fetch falhou). Antes de editar ou publicar, rode 'git pull' e confirme que está atualizado."
  exit 0
fi

ATRAS=$(git rev-list --count HEAD..origin/"$RAMO" 2>/dev/null || echo 0)
FRENTE=$(git rev-list --count origin/"$RAMO"..HEAD 2>/dev/null || echo 0)

if [ "$ATRAS" = "0" ]; then
  echo "SINCRONIZAÇÃO: ramo $RAMO já está atualizado com o GitHub."
  exit 0
fi

if [ "$FRENTE" = "0" ]; then
  if git pull -q --ff-only --autostash origin "$RAMO" >/dev/null 2>&1; then
    echo "SINCRONIZAÇÃO: baixei $ATRAS publicação(ões) novas do GitHub em $RAMO (git pull). Último commit: $(git log -1 --format='%h %s')."
  else
    echo "ATENÇÃO SINCRONIZAÇÃO: há $ATRAS publicação(ões) novas no GitHub e o git pull automático não concluiu (provável conflito com alteração local não salva). NÃO edite nem publique antes de resolver: rode 'git status', salve ou descarte a alteração local e faça 'git pull --rebase'. Avise o Silvio."
  fi
else
  echo "ATENÇÃO SINCRONIZAÇÃO: este Mac tem $FRENTE commit(s) local(is) não publicado(s) e o GitHub tem $ATRAS novo(s). NÃO faça push agora. Rode 'git pull --rebase', resolva conflitos preservando as duas partes e só então publique. Nunca use 'push --force'. Avise o Silvio."
fi
exit 0
