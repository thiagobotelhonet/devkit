using System.Collections.Concurrent;
using System.Net;
using System.Net.Sockets;
using System.Text;

namespace Tests.Integration.Infra;

/// <summary>
/// Servidor SMTP mínimo, sem TLS nem autenticação (ADR-018): guarda cada mensagem aceita, responde ao DATA com o texto
/// configurado (para simular o id do fornecedor) e pode recusar as próximas mensagens.
/// </summary>
public sealed class FakeSmtpServer : IAsyncDisposable
{
    private readonly TcpListener listener = new(IPAddress.Loopback, 0);
    private readonly CancellationTokenSource stop = new();
    private Task? loop;
    private int rejectNext;

    public int Port => ((IPEndPoint)listener.LocalEndpoint).Port;
    public ConcurrentQueue<string> Messages { get; } = new();

    /// <summary>Resposta ao fim do DATA; <c>{id}</c> vira um UUID novo por mensagem.</summary>
    public string DataResponse { get; set; } = "250 OK {id}";

    /// <summary>Recusa as próximas <paramref name="count"/> mensagens com 554.</summary>
    public void RejectNext(int count) => Interlocked.Exchange(ref rejectNext, count);

    public static FakeSmtpServer Start()
    {
        var server = new FakeSmtpServer();
        server.listener.Start();
        server.loop = server.AcceptAsync();
        return server;
    }

    private async Task AcceptAsync()
    {
        while (!stop.IsCancellationRequested)
        {
            using var client = await listener.AcceptTcpClientAsync(stop.Token);
            await using var stream = client.GetStream();
            using var reader = new StreamReader(stream, Encoding.ASCII);
            await using var writer = new StreamWriter(stream, Encoding.ASCII) { NewLine = "\r\n", AutoFlush = true };
            await writer.WriteLineAsync("220 localhost ESMTP");
            while (await reader.ReadLineAsync(stop.Token) is { } line)
            {
                var command = line.ToUpperInvariant();
                if (command.StartsWith("EHLO", StringComparison.Ordinal) || command.StartsWith("HELO", StringComparison.Ordinal))
                    await writer.WriteLineAsync("250 localhost");
                else if (command == "DATA")
                {
                    await writer.WriteLineAsync("354 End data with <CR><LF>.<CR><LF>");
                    var data = new StringBuilder();
                    while (await reader.ReadLineAsync(stop.Token) is { } dataLine && dataLine != ".") data.AppendLine(dataLine);
                    if (Interlocked.Decrement(ref rejectNext) >= 0)
                    {
                        await writer.WriteLineAsync("554 Transaction failed");
                        continue;
                    }
                    Interlocked.Exchange(ref rejectNext, 0);
                    Messages.Enqueue(data.ToString());
                    await writer.WriteLineAsync(DataResponse.Replace("{id}", Guid.NewGuid().ToString("D"), StringComparison.Ordinal));
                }
                else if (command == "QUIT")
                {
                    await writer.WriteLineAsync("221 Bye");
                    break;
                }
                else await writer.WriteLineAsync("250 OK");
            }
        }
    }

    public async ValueTask DisposeAsync()
    {
        await stop.CancelAsync();
        listener.Stop();
        try { if (loop is not null) await loop; } catch (OperationCanceledException) { } catch (SocketException) { } catch (ObjectDisposedException) { }
        stop.Dispose();
    }
}
