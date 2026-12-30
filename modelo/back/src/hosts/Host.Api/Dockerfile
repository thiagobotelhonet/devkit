# syntax=docker/dockerfile:1
FROM mcr.microsoft.com/dotnet/sdk:10.0.405-noble AS build
WORKDIR /src
COPY Directory.Build.props Directory.Packages.props global.json ./
COPY src/ ./src/
RUN dotnet restore src/hosts/Host.Api/Host.Api.csproj
RUN dotnet publish src/hosts/Host.Api/Host.Api.csproj -c Release -o /app/publish --no-restore /p:UseAppHost=false

# A 10.0.16 corrige as falhas do runtime publicadas em 08/12/2026. Suba junto com o SDK e os pacotes.
FROM mcr.microsoft.com/dotnet/aspnet:10.0.16-noble AS runtime
WORKDIR /app
ENV ASPNETCORE_URLS=http://+:8080 DOTNET_EnableDiagnostics=0
COPY --from=build /app/publish .
USER app
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=5s --retries=5 CMD ["dotnet", "Host.Api.dll", "healthcheck"]
ENTRYPOINT ["dotnet", "Host.Api.dll"]
