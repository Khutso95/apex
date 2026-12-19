FROM node:22-bookworm AS web
WORKDIR /src
ENV CI=1
ENV EXPO_NO_TELEMETRY=1
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npx expo export --platform web

FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY csharp/ApexBet.Book/ ./book/
RUN dotnet publish book/ApexBet.Book.csproj -c Release -o /app

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=build /app .
COPY --from=web /src/dist ./wwwroot
ENV PORT=8080
ENV APEXBET_DATA=/data
EXPOSE 8080
ENTRYPOINT ["dotnet", "ApexBet.Book.dll"]
