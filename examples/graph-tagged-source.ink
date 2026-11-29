@startuml
title Parcel handoff

class Intake $active
interface Counter $active $service
class Draft $internal
class Archive $archive

Intake -- Counter : assign parcel
remove $internal
remove @unlinked
restore $archive
@enduml
