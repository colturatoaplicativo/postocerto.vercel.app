# Especificação de Segurança — SentinelLog (Ocorrências Operacionais)

## 1. Invariantes de Dados
1. Toda ocorrência em `/ocorrencias/{ocorrenciaId}` pertence obrigatoriamente a um único `userId` igual ao `request.auth.uid` do criador autenticado e verificado (`request.auth.token.email_verified == true`).
2. Nenhum usuário não autenticado ou com e-mail não verificado pode ler, listar, criar, atualizar ou excluir registros em `/ocorrencias`.
3. Nenhum usuário autenticado pode ler (`get` ou `list`), editar ou excluir ocorrências pertencentes a outro `userId`.
4. Campos de identidade e auditoria (`userId` e `createdAt`) são imutáveis após a criação; `createdAt` e `updatedAt` devem ser estritamente `request.time`.
5. Todos os campos de texto, listas (`envolvidosPessoas <= 30`, `envolvidosVeiculos <= 20`, `midias <= 30`) e IDs de documento (`^[a-zA-Z0-9_\-]+$`, max 128 chars) possuem limites explícitos de tamanho e formato.
6. Atualizações só são permitidas mediante ramificações explícitas com `affectedKeys().hasOnly(...)` + validação completa `isValidOcorrencia(...)`.

## 2. Payloads "Dirty Dozen" (Testes Adversariais)
1. **Unauthenticated Create**: Usuário sem `request.auth` tenta criar uma ocorrência. -> `PERMISSION_DENIED`
2. **Unverified Email Write**: Usuário autenticado com `email_verified: false` tenta criar ou editar ocorrência. -> `PERMISSION_DENIED`
3. **Identity Spoofing on Create**: Usuário A tenta criar documento com `userId: "user-B"`. -> `PERMISSION_DENIED`
4. **Cross-Tenant Get / List**: Usuário A tenta ler (`get`) ou listar (`list` sem filtro `userId == uid`) documento do Usuário B. -> `PERMISSION_DENIED`
5. **Shadow / Ghost Field Injection**: Usuário autenticado envia campo extra não permitido (`isAdmin: true` ou `approvedBy: "system"`). -> `PERMISSION_DENIED`
6. **ID Poisoning**: Usuário tenta criar documento com ID contendo caracteres inválidos ou > 128 caracteres (`../admin` ou 200 chars). -> `PERMISSION_DENIED`
7. **Timestamp Forgery on Create**: Cliente envia `createdAt` manual no passado em vez de `serverTimestamp()`. -> `PERMISSION_DENIED`
8. **Immutable Field Mutation**: Usuário tenta alterar `userId` ou `createdAt` em um `update`. -> `PERMISSION_DENIED`
9. **Invalid Enum Value**: Usuário envia `tipo: "OUTRO"` ou `criticidade: "Extrema"`. -> `PERMISSION_DENIED`
10. **Denial-of-Wallet String Overflow**: Usuário envia `oQueAconteceu` com > 5000 caracteres ou `local` com > 160 caracteres. -> `PERMISSION_DENIED`
11. **Array Overflow**: Usuário envia `midias` com 35 itens (> 30) ou `envolvidosPessoas` com 35 itens (> 30). -> `PERMISSION_DENIED`
12. **Protocol Pattern Bypass**: Usuário envia `protocolo: "INVALIDO"` que não segue `^(RPO|RO)-\d{4}-\d{3,6}$`. -> `PERMISSION_DENIED`
