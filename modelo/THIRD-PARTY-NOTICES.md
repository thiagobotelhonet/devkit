# Avisos de terceiros

## Modular API Template

Partes deste projeto derivam do Modular API Template, licenciado sob a licença MIT: as bibliotecas `Shared.*` e os módulos `Module.Identity`, `Module.Audit` e `Module.Email` (em `back/src/`), os testes (`back/tests/`), os templates dos geradores de módulo e de caso de uso (`back/templates/`), a infraestrutura (`infra/` e o `compose.yaml`, na raiz do repositório) e os scripts (`scripts/` e `back/scripts/`). Essas partes foram adaptadas para o Devkit Produto. A licença MIT exige que o aviso de copyright e o texto da licença acompanhem cópias ou partes substanciais do software; o texto integral segue abaixo.

```text
MIT License

Copyright (c) 2026 Thiago Corrêa

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Outros componentes

Keycloak, PostgreSQL, Grafana, Prometheus, Tempo, Loki, OpenTelemetry Collector e os pacotes NuGet usados pela solução têm licenças próprias, que não são reproduzidas aqui.
