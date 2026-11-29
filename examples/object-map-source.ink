@startuml
title Dispatch lookups

map "Dispatch registry" as Registry {
  dock 4 => Ready by noon
  dock 7 =>
  night => Gate opens\nAfter 18:00
  dock 4 => Ready at 14:00
}

object Parcel
Parcel --> Registry : lookup
hide Registry
@enduml
