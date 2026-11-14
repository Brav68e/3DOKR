# syntax=docker/dockerfile:1
FROM mcr.microsoft.com/dotnet/sdk:7.0 AS build
WORKDIR /src

# Restauration NuGet d'abord pour profiter du cache
COPY Worker.csproj .
RUN dotnet restore

COPY Program.cs .
RUN dotnet publish -c Release --self-contained false --no-restore -o /app/publish

FROM mcr.microsoft.com/dotnet/runtime:7.0
WORKDIR /app

COPY --from=build /app/publish .

# Utilisateur non-root (l'UID 10001 est aussi possible dans les orchestrateurs)
RUN useradd --system --uid 10001 --no-create-home app
USER app

# Le worker n'a pas de port : il touche /tmp/healthy a chaque tour de boucle
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
    CMD test -n "$(find /tmp/healthy -mmin -1 2>/dev/null)"

ENTRYPOINT ["dotnet", "Worker.dll"]
