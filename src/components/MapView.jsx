import { useMemo } from 'react'
import L from 'leaflet'
import { MapContainer, Marker, TileLayer, ZoomControl } from 'react-leaflet'
import MarkerClusterGroup from 'react-leaflet-cluster'
import { jitter, pinLabel } from '../lib/utils.js'

const LONDON = [51.5072, -0.1276]

function priceIcon(l, active) {
  const label = pinLabel(l)
  return L.divIcon({
    className: 'pin-wrap',
    html: `<div class="pin pin-${l.type} ${active ? 'pin-active' : ''}">${label}</div>`,
    iconSize: null,
    iconAnchor: [0, 0],
  })
}

export default function MapView({ listings, activeId, onSelect }) {
  const points = useMemo(
    () => listings
      .filter((l) => l.lat != null && l.lng != null)
      .map((l) => ({ l, pos: l.location_approx ? jitter(l.id, l.lat, l.lng) : [l.lat, l.lng] })),
    [listings]
  )
  return (
    <MapContainer center={LONDON} zoom={10} zoomControl={false} className="map" scrollWheelZoom>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <ZoomControl position="topright" />
      <MarkerClusterGroup
        chunkedLoading
        maxClusterRadius={36}
        disableClusteringAtZoom={13}
        showCoverageOnHover={false}
        iconCreateFunction={(c) => L.divIcon({ className: 'pin-wrap', html: `<div class="cluster">${c.getChildCount()}</div>`, iconSize: null })}
      >
      {points.map(({ l, pos }) => (
        <Marker
          key={l.id}
          position={pos}
          icon={priceIcon(l, l.id === activeId)}
          zIndexOffset={l.id === activeId ? 1000 : 0}
          eventHandlers={{ click: () => onSelect(l.id) }}
          title={l.title}
        />
      ))}
      </MarkerClusterGroup>
    </MapContainer>
  )
}
