@startuml
title Reservation workflow
class Customer
class Booking
Customer --> Booking : "requester" reserves "reservation"
Booking ..> Customer : "reference"
@enduml
