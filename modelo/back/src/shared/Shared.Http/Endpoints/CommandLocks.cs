using System.Buffers.Binary;
using System.Security.Cryptography;
using System.Text;

namespace Shared.Http.Endpoints;

/// <summary>
/// Identificador de <c>pg_advisory_xact_lock</c> de uma chave de consistência. É o mesmo cálculo usado por
/// <see cref="CommandAttribute"/>: rotinas de operação que escrevem fora de um caso de uso (por exemplo, um comando de
/// linha de comando) usam este método para se serializar com os comandos que protegem a mesma invariante.
/// </summary>
public static class CommandLocks
{
    /// <summary>
    /// Primeiros 8 bytes, em big-endian, do SHA-256 UTF-8 da chave já resolvida. Diferencia maiúsculas: a chave de um
    /// <c>[Command]</c> sem argumento é o nome do módulo exatamente como o módulo o declara.
    /// </summary>
    /// <exception cref="ArgumentException">Chave nula, vazia ou só com espaços.</exception>
    public static long IdOf(string key)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(key);
        return BinaryPrimitives.ReadInt64BigEndian(SHA256.HashData(Encoding.UTF8.GetBytes(key)));
    }
}
