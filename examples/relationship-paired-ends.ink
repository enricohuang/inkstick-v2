@startuml
title Membership index
class Catalogue
class Entry
Catalogue "1"/catalogue --> "0..*"/"ordered entries" Entry : indexes
@enduml
