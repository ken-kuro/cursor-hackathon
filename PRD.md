# Relief Load Balancer - Product Requirements Document

## Problem Statement

Disaster relief suffers from two critical coordination failures:
1. **Input Bottleneck**: Duplicate, unstructured pleas overwhelm responders
2. **Logistics Failure ("5000 Noodle Problem")**: No shared view of saturation leads to over/under-supply

## Core Algorithms

### Saturation Score
```
Saturation = (Known_Deliveries + Estimated_External_Aid) / Total_Need
```
- Confidence score indicates data reliability
- Time-decay model estimates invisible external aid

### Priority Routing
```
Priority = (Urgency × NeedGap × UncertaintyBonus × CapacityMatch) / (1 + Distance)
```

## Data Models

### Incident
- `id`, `coordinates`, `locationName`, `accessibilityScore`
- `needs`: { food, water, medical, shelter, rescue }
- `urgencyWeight`: 1-5
- `status`: unverified | verified_pending | in_progress | partially_satisfied | satisfied | closed
- `deliveries[]`: tracking partial fulfillment
- `saturation`: { score, confidence, byCategory, gap }

### Rescuer
- `id`, `name`, `currentLocation`, `vehicleType`
- `capacity`: what supplies they carry
- `status`: available | en_route | on_site | offline
- `currentAssignment`: incident ID
- `trustScore`: 0-1

## User Flows

### Coordinator
1. See real-time map with saturation-colored incidents
2. View incident list with priorities
3. AI Triage: paste messages → auto-create incidents
4. Monitor rescuer positions and assignments
5. Verify deliveries

### Rescuer
1. Select profile or create new
2. See map with incidents (GPS-enabled)
3. Accept mission → Navigate → Arrive → Log delivery
4. Real-time status updates

## Tech Stack
- Frontend: React + Vite + TypeScript + Tailwind + Google Maps
- Backend: Node.js + Express + Socket.io
- AI: Google Gemini API
- Database: In-memory (MVP)

## Environment Variables
- `GEMINI_API_KEY` - for AI message parsing
- `VITE_GOOGLE_MAPS_API_KEY` - for map integration

