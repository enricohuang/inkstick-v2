@startuml
title Receiving [[index Help index]]
skinparam topurl https://example.org/warehouse/
class Ledger [[records]]
skinparam topurl https://example.net/guide/
class Manifest [[overview]]
Ledger --> Manifest [[review]] : check [[form Form]]
@enduml
