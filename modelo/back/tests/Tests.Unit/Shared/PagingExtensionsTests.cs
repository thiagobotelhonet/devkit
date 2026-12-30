using System.Collections;
using System.Linq.Expressions;
using Microsoft.EntityFrameworkCore.Query;
using Shared.Contracts.Common;
using Shared.Data.Extensions;
using Shouldly;

namespace Tests.Unit.Shared;

/// <summary>
/// <c>ToPagedResultAsync</c> sem banco: o deslocamento é calculado em <see cref="long"/>, e a página além do fim volta vazia
/// só com a contagem, sem a consulta dos itens. Com <c>(page - 1) * size</c> em <see cref="int"/>, a conta estourava: o
/// OFFSET negativo virava 500 no PostgreSQL, e um estouro que dava a volta até um valor válido devolvia outra página.
/// </summary>
public sealed class PagingExtensionsTests
{
    private static readonly int[] FortyOneItems = [.. Enumerable.Range(1, 41)];

    [Theory]
    [InlineData(int.MaxValue, 100)] // em int, (page - 1) * size dá -200
    [InlineData(int.MaxValue, 20)] // tamanho padrão: -40
    [InlineData(67_108_865, 64)] // em int, 67.108.864 * 64 dá a volta até 0 e devolvia a primeira página
    [InlineData(4, 20)] // logo depois do fim, sem estouro
    public async Task Page_beyond_the_end_returns_an_empty_page_without_querying_the_items(int page, int size)
    {
        var query = new CountingQueryable<int>(FortyOneItems);

        var result = await query.ToPagedResultAsync(new PagedRequest(page, size), CancellationToken.None);

        result.Items.ShouldBeEmpty();
        result.Page.ShouldBe(page);
        result.PageSize.ShouldBe(size);
        result.Total.ShouldBe(41);
        query.Executions.ShouldBe(1, "só a contagem deveria consultar");
    }

    [Fact]
    public async Task Last_page_returns_the_remaining_items()
    {
        var query = new CountingQueryable<int>(FortyOneItems);

        var result = await query.ToPagedResultAsync(new PagedRequest(3, 20), CancellationToken.None);

        result.Items.ShouldBe([41]);
        result.Total.ShouldBe(41);
        query.Executions.ShouldBe(2);
    }

    [Fact]
    public async Task Empty_query_returns_the_first_page_with_the_count_only()
    {
        var query = new CountingQueryable<int>([]);

        var result = await query.ToPagedResultAsync(new PagedRequest(), CancellationToken.None);

        result.Items.ShouldBeEmpty();
        result.Page.ShouldBe(1);
        result.Total.ShouldBe(0);
        query.Executions.ShouldBe(1);
    }

    /// <summary>
    /// Consulta LINQ em memória que os métodos assíncronos do EF Core aceitam e que conta as execuções (contagem e leitura
    /// dos itens). Suporta só o que <c>ToPagedResultAsync</c> usa: <c>LongCountAsync</c>, <c>Skip</c>, <c>Take</c> e
    /// <c>ToListAsync</c>.
    /// </summary>
    private sealed class CountingQueryable<T> : IQueryable<T>, IAsyncEnumerable<T>
    {
        private readonly CountingProvider provider;

        public CountingQueryable(IEnumerable<T> items)
        {
            var source = items.AsQueryable();
            provider = new CountingProvider(source.Provider);
            Expression = source.Expression;
        }

        public CountingQueryable(CountingProvider provider, Expression expression)
        {
            this.provider = provider;
            Expression = expression;
        }

        public int Executions => provider.Executions;
        public Type ElementType => typeof(T);
        public Expression Expression { get; }
        public IQueryProvider Provider => provider;

        public IEnumerator<T> GetEnumerator() => provider.Inner.CreateQuery<T>(Expression).GetEnumerator();
        IEnumerator IEnumerable.GetEnumerator() => GetEnumerator();

        public async IAsyncEnumerator<T> GetAsyncEnumerator(CancellationToken cancellationToken = default)
        {
            provider.Executions++;
            await Task.Yield();
            foreach (var item in this)
            {
                cancellationToken.ThrowIfCancellationRequested();
                yield return item;
            }
        }
    }

    private sealed class CountingProvider(IQueryProvider inner) : IAsyncQueryProvider
    {
        public IQueryProvider Inner { get; } = inner;
        public int Executions { get; set; }

        public IQueryable CreateQuery(Expression expression) => throw new NotSupportedException();
        public IQueryable<TElement> CreateQuery<TElement>(Expression expression) => new CountingQueryable<TElement>(this, expression);
        public object? Execute(Expression expression) => Inner.Execute(expression);
        public TResult Execute<TResult>(Expression expression) => Inner.Execute<TResult>(expression);

        public TResult ExecuteAsync<TResult>(Expression expression, CancellationToken cancellationToken = default)
        {
            if (typeof(TResult) != typeof(Task<long>))
                throw new NotSupportedException($"Execução assíncrona não suportada: {typeof(TResult)}.");
            Executions++;
            return (TResult)(object)Task.FromResult(Inner.Execute<long>(expression));
        }
    }
}
