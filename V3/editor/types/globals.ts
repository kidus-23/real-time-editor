import { User } from "./types";

declare global {
    interface CustomJwtSessionClaims {
        email: User["email"];
        fullName: User["fullName"];
        image: User["image"];
    }
}
