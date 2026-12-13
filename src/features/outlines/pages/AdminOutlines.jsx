import AdminResourceManager from '../../admin/components/AdminResourceManager'
import { outlinesAdminConfig } from '../lib/outlinesAdminConfig'

export default function AdminOutlines() {
  return (
    <AdminResourceManager
      table="outlines"
      title="Outlines"
      config={outlinesAdminConfig}
      orderBy={[
        { column: 'level', ascending: true },
        { column: 'semester', ascending: true },
        { column: 'code', ascending: true },
      ]}
    />
  )
}
