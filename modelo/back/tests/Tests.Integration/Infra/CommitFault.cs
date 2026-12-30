using System.Data.Common;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Module.Identity.Domain;

namespace Tests.Integration.Infra;

/// <summary>
/// Falhas de confirmação para o bootstrap de identidade, armadas uma vez por teste: depois de o servidor confirmar (a
/// resposta "se perde"), antes de confirmar, e na verificação por conexão nova que o bootstrap faz em seguida.
/// </summary>
public sealed class CommitFault : IDbTransactionInterceptor, IDbCommandInterceptor
{
    public enum Mode { None, AfterCommit, BeforeCommit, AfterCommitAndVerification }

    /// <summary>Marca da consulta de verificação do bootstrap (<c>TagWith</c>), que a falha de verificação procura.</summary>
    public const string VerificationTag = "Identity.Bootstrap.VerifyCommit";

    // Estado interno depois de AfterCommitAndVerification: a confirmação já falhou e a próxima verificação também falha.
    private const int VerificationPending = (int)Mode.AfterCommitAndVerification + 1;

    private int mode;

    public void Arm(Mode fault) => Volatile.Write(ref mode, (int)fault);

    public Task TransactionCommittedAsync(DbTransaction transaction, TransactionEndEventData eventData, CancellationToken cancellationToken = default)
    {
        var current = (Mode)Volatile.Read(ref mode);
        if (current is Mode.AfterCommit or Mode.AfterCommitAndVerification && WritesAccount(eventData))
        {
            Volatile.Write(ref mode, current == Mode.AfterCommit ? (int)Mode.None : VerificationPending);
            throw new TimeoutException("InjectedAfterCommit");
        }
        return Task.CompletedTask;
    }

    public ValueTask<InterceptionResult> TransactionCommittingAsync(DbTransaction transaction, TransactionEventData eventData, InterceptionResult result, CancellationToken cancellationToken = default)
    {
        if (WritesAccount(eventData) && Interlocked.CompareExchange(ref mode, (int)Mode.None, (int)Mode.BeforeCommit) == (int)Mode.BeforeCommit)
            throw new TimeoutException("InjectedBeforeCommit");
        return ValueTask.FromResult(result);
    }

    public ValueTask<InterceptionResult<DbDataReader>> ReaderExecutingAsync(DbCommand command, CommandEventData eventData, InterceptionResult<DbDataReader> result, CancellationToken cancellationToken = default)
    {
        if (command.CommandText.Contains(VerificationTag, StringComparison.Ordinal)
            && Interlocked.CompareExchange(ref mode, (int)Mode.None, VerificationPending) == VerificationPending)
            throw new TimeoutException("InjectedVerification");
        return ValueTask.FromResult(result);
    }

    // A Outbox também confirma transações neste contexto; só a transação que gravou conta local recebe a falha.
    private static bool WritesAccount(TransactionEventData eventData) =>
        eventData.Context?.ChangeTracker.Entries<User>().Any() == true;
}
