/**
 * The sidebar menu, declared as data.
 *
 * Items carrying a `permission` disappear when the user's token does not grant
 * it, and a section with no visible item disappears entirely -- so the menu
 * never advertises a page that would answer 403. The route guard enforces the
 * same permission; this only keeps the menu honest.
 */

export interface MenuItem {
  label: string
  icon: string
  to: string
  /** Scope required to see this entry. */
  permission?: string
}

export interface MenuSection {
  label: string
  icon: string
  items: MenuItem[]
}

export const menu: MenuSection[] = [
  {
    label: 'Home',
    icon: 'pi pi-home',
    items: [
      { label: 'Dashboard', icon: 'pi pi-chart-bar', to: '/dashboard' },
      // Opens on the active projects: a filter in the link, not in the screen,
      // so it shows in the bar and can be cleared there.
      {
        label: 'Projects',
        icon: 'pi pi-briefcase',
        to: '/project/projects?active=true',
        permission: 'totem.project.read',
      },
    ],
  },
  {
    label: 'Contacts',
    icon: 'pi pi-address-book',
    items: [
      { label: 'Contacts', icon: 'pi pi-user', to: '/contacts', permission: 'totem.contact.read' },
      { label: 'Tags', icon: 'pi pi-tags', to: '/contact-tags', permission: 'totem.contacttag.read' },
    ],
  },
  {
    label: 'Accounting',
    icon: 'pi pi-wallet',
    // No Movements entry: movements are always reached through their account.
    items: [
      {
        label: 'Accounts',
        icon: 'pi pi-book',
        to: '/accounting/accounts',
        permission: 'totem.account.read',
      },
      {
        label: 'Categories',
        icon: 'pi pi-tags',
        to: '/accounting/categories',
        permission: 'totem.accountcategory.read',
      },
      {
        label: 'Budgets',
        icon: 'pi pi-chart-pie',
        to: '/accounting/budgets',
        permission: 'totem.budget.read',
      },
      {
        label: 'Expenses',
        icon: 'pi pi-receipt',
        to: '/accounting/expenses',
        permission: 'totem.expense.read',
      },
      {
        label: 'Payments',
        icon: 'pi pi-money-bill',
        to: '/accounting/payments',
        permission: 'totem.payment.read',
      },
    ],
  },
  {
    label: 'Documents',
    icon: 'pi pi-folder',
    items: [
      {
        label: 'Documents',
        icon: 'pi pi-file',
        to: '/documents/documents',
        permission: 'totem.document.read',
      },
      {
        label: 'Categories',
        icon: 'pi pi-tags',
        to: '/documents/tag-categories',
        permission: 'totem.documenttagcategory.read',
      },
    ],
  },
  {
    label: 'Website',
    icon: 'pi pi-globe',
    items: [
      {
        label: 'Configuration',
        icon: 'pi pi-cog',
        to: '/website/configuration',
        permission: 'totem.website.read',
      },
      {
        label: 'Menus',
        icon: 'pi pi-sitemap',
        to: '/website/menus',
        permission: 'totem.websitemenu.read',
      },
      {
        label: 'Pages',
        icon: 'pi pi-file',
        to: '/website/pages',
        permission: 'totem.websitepage.read',
      },
    ],
  },
  {
    label: 'Settings',
    icon: 'pi pi-cog',
    items: [
      {
        label: 'Users',
        icon: 'pi pi-users',
        to: '/settings/users',
        permission: 'totem.user.read',
      },
      {
        label: 'Payment methods',
        icon: 'pi pi-credit-card',
        to: '/settings/payment-methods',
        permission: 'totem.paymentmethod.read',
      },
      {
        label: 'Configuration',
        icon: 'pi pi-sliders-h',
        to: '/settings/configuration',
        permission: 'totem.configuration.read',
      },
    ],
  },
]
