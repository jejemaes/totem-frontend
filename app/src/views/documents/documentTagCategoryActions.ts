/*
 * The actions beside a document tag category's form, drawn by the RecordEditor
 * of DocumentTagCategoryPage. Its own module because the categories have no
 * source: their list is a tree (DocumentTagCategoryTreeView), not a ListView,
 * and keeps its own <DeleteButton>.
 */
import { deleteAction, type RecordAction } from '@/components/actions/actions'
import {
  deleteDocumentTagCategory,
  type DocumentTagCategoryRow,
} from '@/resources/documentTagCategories'

/** A category still holding tags is refused (PROTECT): the banner says so. */
export const DOCUMENT_TAG_CATEGORY_ACTIONS: RecordAction<DocumentTagCategoryRow>[] = [
  deleteAction<DocumentTagCategoryRow>({
    permission: 'totem.documenttagcategory.delete',
    header: 'Delete this category?',
    message: (category) =>
      `“${category.name}” will be deleted. A category still holding tags cannot be.`,
    remove: (category) => deleteDocumentTagCategory(category.id),
  }),
]
