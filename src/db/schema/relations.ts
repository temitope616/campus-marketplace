import { relations } from "drizzle-orm";
import { user } from "./auth";
import { campusLocations, profiles, studentVerifications, universities } from "./accounts";
import { categories, favourites, productImages, products } from "./listings";
import { conversations, messages, notifications } from "./messaging";
import { reports } from "./moderation";
import { featuredListings, featuredPackages, payments } from "./payments";

export const userRelations = relations(user, ({ one, many }) => ({
  profile: one(profiles, { fields: [user.id], references: [profiles.userId] }),
  products: many(products),
  favourites: many(favourites),
  notifications: many(notifications),
  verifications: many(studentVerifications, { relationName: "verificationOwner" }),
}));

export const universityRelations = relations(universities, ({ many }) => ({
  locations: many(campusLocations),
  profiles: many(profiles),
}));

export const campusLocationRelations = relations(campusLocations, ({ one }) => ({
  university: one(universities, {
    fields: [campusLocations.universityId],
    references: [universities.id],
  }),
}));

export const profileRelations = relations(profiles, ({ one }) => ({
  user: one(user, { fields: [profiles.userId], references: [user.id] }),
  university: one(universities, { fields: [profiles.universityId], references: [universities.id] }),
}));

export const studentVerificationRelations = relations(studentVerifications, ({ one }) => ({
  user: one(user, {
    fields: [studentVerifications.userId],
    references: [user.id],
    relationName: "verificationOwner",
  }),
}));

export const categoryRelations = relations(categories, ({ many }) => ({
  products: many(products),
}));

export const productRelations = relations(products, ({ one, many }) => ({
  seller: one(user, { fields: [products.sellerId], references: [user.id] }),
  category: one(categories, { fields: [products.categoryId], references: [categories.id] }),
  location: one(campusLocations, { fields: [products.locationId], references: [campusLocations.id] }),
  university: one(universities, { fields: [products.universityId], references: [universities.id] }),
  images: many(productImages),
  favourites: many(favourites),
  conversations: many(conversations),
  featuredListings: many(featuredListings),
}));

export const productImageRelations = relations(productImages, ({ one }) => ({
  product: one(products, { fields: [productImages.productId], references: [products.id] }),
}));

export const favouriteRelations = relations(favourites, ({ one }) => ({
  user: one(user, { fields: [favourites.userId], references: [user.id] }),
  product: one(products, { fields: [favourites.productId], references: [products.id] }),
}));

export const conversationRelations = relations(conversations, ({ one, many }) => ({
  product: one(products, { fields: [conversations.productId], references: [products.id] }),
  buyer: one(user, { fields: [conversations.buyerId], references: [user.id], relationName: "buyer" }),
  seller: one(user, { fields: [conversations.sellerId], references: [user.id], relationName: "seller" }),
  messages: many(messages),
}));

export const messageRelations = relations(messages, ({ one }) => ({
  conversation: one(conversations, {
    fields: [messages.conversationId],
    references: [conversations.id],
  }),
  sender: one(user, { fields: [messages.senderId], references: [user.id] }),
}));

export const notificationRelations = relations(notifications, ({ one }) => ({
  user: one(user, { fields: [notifications.userId], references: [user.id] }),
}));

export const reportRelations = relations(reports, ({ one }) => ({
  reporter: one(user, { fields: [reports.reporterId], references: [user.id], relationName: "reporter" }),
  reportedUser: one(user, {
    fields: [reports.reportedUserId],
    references: [user.id],
    relationName: "reportedUser",
  }),
  product: one(products, { fields: [reports.productId], references: [products.id] }),
}));

export const paymentRelations = relations(payments, ({ one }) => ({
  user: one(user, { fields: [payments.userId], references: [user.id] }),
  product: one(products, { fields: [payments.productId], references: [products.id] }),
  package: one(featuredPackages, { fields: [payments.packageId], references: [featuredPackages.id] }),
}));

export const featuredListingRelations = relations(featuredListings, ({ one }) => ({
  product: one(products, { fields: [featuredListings.productId], references: [products.id] }),
  package: one(featuredPackages, {
    fields: [featuredListings.packageId],
    references: [featuredPackages.id],
  }),
  payment: one(payments, { fields: [featuredListings.paymentId], references: [payments.id] }),
}));
