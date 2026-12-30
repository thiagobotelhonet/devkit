using Module.Email.Domain;
using Shouldly;

namespace Tests.Unit.Email;

/// <summary>Ordem dos status do envio (ADR-018).</summary>
public sealed class DeliveryStatusTests
{
    [Theory]
    [InlineData(DeliveryStatus.Pending, 0)]
    [InlineData(DeliveryStatus.Accepted, 1)]
    [InlineData(DeliveryStatus.Delivered, 2)]
    [InlineData(DeliveryStatus.Bounced, 3)]
    [InlineData(DeliveryStatus.Complained, 3)]
    public void Rank_follows_the_data_model(DeliveryStatus status, short rank) =>
        DeliveryStatusOrder.Rank(status).ShouldBe(rank);

    [Theory]
    [InlineData(DeliveryStatus.Pending, DeliveryStatus.Accepted, true)]
    [InlineData(DeliveryStatus.Accepted, DeliveryStatus.Delivered, true)]
    [InlineData(DeliveryStatus.Accepted, DeliveryStatus.Bounced, true)]
    [InlineData(DeliveryStatus.Delivered, DeliveryStatus.Complained, true)]
    [InlineData(DeliveryStatus.Delivered, DeliveryStatus.Bounced, true)]
    [InlineData(DeliveryStatus.Bounced, DeliveryStatus.Delivered, false)]
    [InlineData(DeliveryStatus.Bounced, DeliveryStatus.Complained, false)]
    [InlineData(DeliveryStatus.Complained, DeliveryStatus.Bounced, false)]
    [InlineData(DeliveryStatus.Delivered, DeliveryStatus.Accepted, false)]
    [InlineData(DeliveryStatus.Delivered, DeliveryStatus.Delivered, false)]
    public void Status_only_advances(DeliveryStatus current, DeliveryStatus next, bool advances) =>
        DeliveryStatusOrder.Advances(current, next).ShouldBe(advances);
}
