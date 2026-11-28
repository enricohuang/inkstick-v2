@startuml
title Packing station
skinparam svgDimensionStyle false
!option svgDesc "Station packs a parcel for shipment"
scale 220 width
skinparam dpi 144
class Station
class Parcel
Station -- Parcel : packs
@enduml
