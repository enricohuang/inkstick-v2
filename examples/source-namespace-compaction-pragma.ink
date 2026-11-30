@startuml
title Harbor reading
class Harbor.Receiving.Manifest
class Harbor.Receiving.Gate
Harbor.Receiving.Manifest --> Harbor.Receiving.Gate
!pragma useIntermediatePackages false
set separator /
@enduml
