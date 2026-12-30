using Shared.Kernel.Entities;
using Shared.Kernel.Text;

namespace Module.ModuleName.Domain;

/// <summary>{{Singular}}: o que o cadastro guarda. Os campos só mudam pelos métodos daqui, já limpos.</summary>
public sealed class EntityName : BaseEntity
{
    /// <summary>Limite do nome: o mesmo no validator, na coluna e no painel.</summary>
    public const int NameMaxLength = 200;

    private EntityName() { }

    public string Name { get; private set; } = "";

    /// <summary>
    /// O nome sem acento e em minúsculas. A lista busca e ordena por ele, e dois nomes que só diferem nisso contam como
    /// repetidos.
    /// </summary>
    public string SearchName { get; private set; } = "";

    /// <summary>
    /// Muda a cada gravação. Quem edita devolve a que leu: se for outra, alguém gravou no meio do caminho.
    /// </summary>
    public uint Version { get; private set; }

    public static EntityName Create(string name, bool isActive)
    {
        var entity = new EntityName();
        entity.Update(name, isActive);
        return entity;
    }

    public void Update(string name, bool isActive)
    {
        Name = TextCleaning.Collapse(name);
        SearchName = TextCleaning.NormalizeForSearch(name);
        IsActive = isActive;
    }
}
