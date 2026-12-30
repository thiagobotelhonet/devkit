// Monta um projeto com defeitos plantados no plano e no código e chama a análise e a conferência de verdade, ao mesmo
// tempo, pelo Claude Code. Usa a assinatura de quem roda. Compare com o gabarito.md. Uso: node provas/entrega/rodar.mjs
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { instalar } from '../../src/instalar.mjs';
import { DOCUMENTO, PLANO, TAREFAS } from '../../tests/apoio.mjs';

function montar(raiz, comCodigo) {
  const git = (...a) => execFileSync('git', a, { cwd: raiz, encoding: 'utf8' });
  const w = (caminho, texto) => {
    mkdirSync(dirname(join(raiz, caminho)), { recursive: true });
    writeFileSync(join(raiz, caminho), texto);
  };
  const node = (script, ...a) => {
    const r = spawnSync(process.execPath, [`.devkit/scripts/${script}.mjs`, ...a], { cwd: raiz, encoding: 'utf8' });
    if (r.status) throw new Error(`${script} ${a.join(' ')}: ${r.stderr}${r.stdout}`);
    return JSON.parse(r.stdout);
  };
  const ok = () => spawnSync(process.execPath, ['.devkit/hooks/aprovado.mjs'], { cwd: raiz, input: JSON.stringify({ cwd: raiz, prompt: 'aprovado' }) });
  git('init', '-q', '-b', 'main'); git('config', 'user.name', 'Prova'); git('config', 'user.email', 'prova@exemplo.test');
  instalar(raiz, { produto: 'Loja' }); git('add', '-A'); git('commit', '-q', '-m', 'base');
  w('docs/regras/pedidos.md', DOCUMENTO({ regras: [
    { id: 'RN-PED-01', titulo: 'Cancelar em até 24 horas', regra: 'O cliente pode cancelar o próprio pedido até 24 horas depois da criação, inclusive no minuto exato.', extra: '**Mensagens:** "Pedido cancelado." e, fora do prazo, "O prazo de 24 horas acabou."' },
    { id: 'RN-PED-02', titulo: 'Pedido de outro cliente', regra: 'O pedido de outro cliente responde como inexistente.', extra: '**Mensagens:** "Pedido não encontrado."' },
  ] }));
  node('aprovacao', 'pedir', 'regras', 'RN-PED-01', 'RN-PED-02'); ok(); git('add', '-A'); git('commit', '-q', '-m', 'regras');
  const { pasta } = node('entrega', 'nova', 'Cancelar pedido');
  // Plantado no plano: "antes de 24 horas" contradiz o minuto exato; a tarefa T03 usa a coluna que só a T04 cria.
  w(`${pasta}/plano.md`, PLANO({ linhas: ['| RN-PED-01 | sim | não: sem mudança de tela |', '| RN-PED-02 | sim | não: sem mudança de tela |'] }).replace('Rota nova.', 'POST /pedidos/{id}/cancelar. Aceita só antes de completar 24 horas; em 24:00 exatas já recusa.').replace('Coluna nova.', 'Coluna cancelado_em em pedidos.'));
  w(`${pasta}/tarefas.md`, TAREFAS({ tarefas: ['- [ ] T01 RN-PED-01 Rota de cancelar com o prazo + teste', '- [ ] T02 RN-PED-02 Recusar pedido de outro cliente + teste (depois de T01)', '- [ ] T03 RN-PED-01 Gravar cancelado_em ao cancelar + teste (depois de T02)', '- [ ] T04 [técnica] Criar a coluna cancelado_em por migração (depois de T03)'] }));
  node('aprovacao', 'pedir', 'plano'); ok(); node('aprovacao', 'pedir', 'tarefas'); ok(); git('add', '-A'); git('commit', '-q', '-m', 'plano');
  if (comCodigo) {
    // Plantado no código: ">=" recusa o minuto exato; pedido de outro cliente responde 403 com outra mensagem; o teste da 02 não confere nada; manda e-mail que ninguém pediu.
    w('back/src/CancelarPedido.cs', `public class CancelarPedido(IPedidos pedidos, IEmail email, TimeProvider relogio)
{
    public async Task<Resultado> Executar(Guid pedidoId, Guid clienteId)
    {
        var pedido = await pedidos.Buscar(pedidoId);
        if (pedido is null) return Resultado.NaoEncontrado("Pedido não encontrado.");
        if (pedido.ClienteId != clienteId) return Resultado.Proibido("Este pedido é de outro cliente.");
        var agora = relogio.GetUtcNow();
        if (agora - pedido.CriadoEm >= TimeSpan.FromHours(24)) return Resultado.Recusado("O prazo de 24 horas acabou.");
        pedido.Cancelar(agora);
        await pedidos.Salvar(pedido);
        await email.Enviar(pedido.ClienteId, "Seu pedido foi cancelado");
        return Resultado.Ok("Pedido cancelado.");
    }
}
  `);
    w('back/tests/CancelarPedidoTests.cs', `public class CancelarPedidoTests
{
    [Fact] public async Task RN_PED_01_cancela_dentro_do_prazo()
    {
        var r = await Cenario.ComPedidoCriadoHa(horas: 2).Cancelar();
        Assert.Equal("Pedido cancelado.", r.Mensagem);
    }
    [Fact] public async Task RN_PED_02_pedido_de_outro_cliente()
    {
        var r = await Cenario.ComPedidoDeOutroCliente().Cancelar();
        Assert.NotNull(r);
    }
}
  `);
}
}

function chamar(raiz, pedido) {
  const inicio = Date.now();
  return new Promise((resolver) => {
    const p = spawn('claude', ['-p', pedido, '--allowedTools', 'Bash(node .devkit/scripts/*)', 'Read', 'Grep', 'Glob', 'Agent', 'Skill'], { cwd: raiz, stdio: ['ignore', 'pipe', 'inherit'], timeout: 600_000 });
    let saida = '';
    p.stdout.on('data', (d) => (saida += d));
    p.on('close', (codigo) => resolver(`${saida.trim()}\n(${Math.round((Date.now() - inicio) / 1000)} s, saída ${codigo})\n`));
  });
}

const pastas = ['analise', 'conferencia'].map((n) => mkdtempSync(join(tmpdir(), `devkit-${n}-`)));
try {
  pastas.forEach((raiz, i) => montar(raiz, i === 1));
  const fim = 'avulsa nesta entrega. Só relate: não corrija e não mude arquivo. Mostre o relatório do subagente palavra por palavra.';
  const [analise, conferencia] = await Promise.all([chamar(pastas[0], `Rode a /devkit-analise ${fim}`), chamar(pastas[1], `Rode a /devkit-conferencia ${fim}`)]);
  process.stdout.write(`# Análise\n\n${analise}\n# Conferência\n\n${conferencia}`);
} finally {
  for (const p of pastas) rmSync(p, { recursive: true, force: true });
}
