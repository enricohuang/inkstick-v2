title Dispatch the checked parcel
(*) --> "Check the seal" as check
check -[#LightBlue,dashed]->[seal intact] "Approve dispatch" as approve
approve -[#SeaGreen,thickness=3]->[signed] "File the receipt" as file
file --> (*)
