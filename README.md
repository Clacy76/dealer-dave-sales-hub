# DealerIQ Platform

Create a new application called DealerIQ Platform. This project is the operational DealerIQ application containing inventory, permanent vehicle QR codes, printing, digital business cards, consultant workspaces, Dave, customer conversations, follow-up, appointments, and the road-to-a-sale deal workspace.

Keep the existing DealerIQ marketing website and DealerIQ Academy intact. Build this application in an isolated development environment. Integrate with Academy through authorized interfaces and reuse its inventory-import implementation where accessible.

Dave is the central agentic AI sales agent within this platform. His backend services must also support an embeddable customer interface for dealership websites.

Do not change existing production domains or migrate live records yet. Follow the supplied phased specification, demonstrate each completed workflow, and prepare a reviewed migration to app.dealeriq.co.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://dealer-dave-sales-hub.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/5255f90f-be74-43ae-a104-bcbbed2984a9).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
