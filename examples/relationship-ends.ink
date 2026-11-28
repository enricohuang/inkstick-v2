@startuml
title Account and parcel records
class Account
class Parcel
Account "1" --> "0..*" Parcel : registers
@enduml
