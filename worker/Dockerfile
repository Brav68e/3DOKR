# 1. Étape de build avec le SDK .NET 7.0 (script Étape 4)
FROM mcr.microsoft.com/dotnet/sdk:7.0 AS build
WORKDIR /src

COPY *.csproj .
RUN dotnet restore

COPY . .
RUN dotnet publish -c release --self-contained false --no-restore -o /app/publish

# 2. Étape finale d'exécution ultra-légère (Runtime .NET 7.0)
FROM mcr.microsoft.com/dotnet/runtime:7.0
WORKDIR /app

COPY --from=build /app/publish .

ENTRYPOINT ["dotnet", "Worker.dll"]