diagram class
title Parcel reservations

class "Pickup account" as Account {
  - customerId: String
  + requestPickup(parcelId: String): Reservation
}

class "Parcel reservation" as Reservation {
  - code: String
  + isExpired(): Boolean
}

class "Priority reservation" as Priority
Priority --|> Reservation
Account "1" --> "0..*" Reservation : holds
