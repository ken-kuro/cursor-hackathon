# Relief Load Balancer - AI Triage Dispatcher

A real-time disaster relief coordination system that solves two critical failures:
1. **Input Bottleneck**: AI-powered triage of duplicate, panic-stricken messages
2. **Logistics Failure**: Shared saturation view to prevent the "5000 Noodle Problem"

## Tech Stack

- **Frontend**: React (Vite) + TypeScript + Tailwind + @vis.gl/react-google-maps
- **Backend**: Node.js + Express + Socket.io
- **Database**: In-memory store (MVP)

## Getting Started

### Option 1: Docker (Recommended)

```bash
# Start both services with Docker Compose
docker-compose up --build

# Or run in detached mode
docker-compose up -d --build

# Stop services
docker-compose down
```

### Option 2: Local Development

#### Prerequisites

- Node.js 18+
- npm or yarn

#### Installation

```bash
# Install backend dependencies
cd backend
npm install

# Install frontend dependencies
cd ../frontend
npm install
```

#### Running the Application

```bash
# Terminal 1: Start the backend
cd backend
npm run dev

# Terminal 2: Start the frontend
cd frontend
npm run dev
```

### Access the Application

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:3001`
- Health Check: `http://localhost:3001/api/health`

### Environment Variables

Create `.env` files from the examples:

**Backend (`backend/.env`):**
```env
PORT=3001
NODE_ENV=development
GEMINI_API_KEY=your_gemini_api_key_here
```

**Frontend (`frontend/.env`):**
```env
VITE_GOOGLE_MAPS_API_KEY=your_google_maps_api_key_here
VITE_API_URL=http://localhost:3001
```

#### Getting API Keys

1. **Google Maps API Key:**
   - Go to [Google Cloud Console](https://console.cloud.google.com/)
   - Create a project and enable "Maps JavaScript API"
   - Create credentials → API Key
   - Restrict to your domain in production

2. **Gemini API Key:**
   - Go to [Google AI Studio](https://aistudio.google.com/)
   - Click "Get API Key"
   - Create a new key or use existing

## Features

### Core Features
- **Real-time Saturation Tracking** - See supply coverage across all incidents
- **AI Message Triage** - Paste emergency messages and auto-extract location, needs, urgency
- **Priority-based Routing** - Smart recommendations for rescuers based on distance, urgency, and capacity
- **Partial Satisfaction** - Track actual deliveries, not just binary "resolved" status
- **Trust Scoring** - Build reputation over time, detect priority inflation

### Coordinator Dashboard
- Triage queue for unverified incidents
- Interactive map with saturation indicators
- Rescuer status panel
- Delivery verification workflow

### Rescuer Mobile View
- GPS-based location tracking
- Recommended missions sorted by priority
- Mission acceptance and navigation
- Delivery logging with supply quantities

## Architecture

### Key Concepts

- **Saturation Score**: A 0-1 value indicating how much of an area's needs have been met
- **Confidence Score**: How much we trust our saturation calculation (accounts for invisible external aid)
- **Priority Score**: Combines urgency, saturation gap, distance, and capacity match to route rescuers

### User Roles

- **Coordinator**: Command center view for triaging, verifying, and managing operations
- **Rescuer**: Field view for accepting missions and logging deliveries

## Project Structure

```
/backend
  /src
    /types          # Shared TypeScript types
    /services       # Saturation, routing, trust logic
    /routes         # REST API endpoints
    /socket         # Real-time event handlers
    server.ts       # Express + Socket.io setup
    store.ts        # In-memory data store

/frontend
  /src
    /components     # React components
    /hooks          # Custom hooks (socket, saturation)
    /types          # Frontend type definitions
    /lib            # Utility functions
```

## License

MIT

